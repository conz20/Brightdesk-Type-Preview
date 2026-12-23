#define _POSIX_C_SOURCE 200809L
#include <math.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/*
 * Fontconfig public API declarations, kept local so this helper can compile
 * on runtime images that provide libfontconfig without development headers.
 * FcFontSet is an explicitly public structure documented by Fontconfig.
 */
typedef int FcBool;
typedef unsigned char FcChar8;
typedef struct _FcConfig FcConfig;
typedef struct _FcPattern FcPattern;
typedef struct _FcObjectSet FcObjectSet;
typedef struct _FcFontSet {
    int nfont;
    int sfont;
    FcPattern **fonts;
} FcFontSet;

_Static_assert(offsetof(FcFontSet, fonts) == 2 * sizeof(int),
               "Unexpected Fontconfig FcFontSet ABI layout");
_Static_assert(sizeof(FcFontSet) == 2 * sizeof(int) + sizeof(FcPattern **),
               "Unexpected Fontconfig FcFontSet ABI size");

extern FcBool FcInit(void);
extern int FcGetVersion(void);
extern FcPattern *FcPatternCreate(void);
extern void FcPatternDestroy(FcPattern *pattern);
extern FcObjectSet *FcObjectSetCreate(void);
extern FcBool FcObjectSetAdd(FcObjectSet *set, const char *object);
extern void FcObjectSetDestroy(FcObjectSet *set);
extern FcFontSet *FcFontList(FcConfig *config, FcPattern *pattern, FcObjectSet *objects);
extern void FcFontSetDestroy(FcFontSet *set);
extern int FcPatternGetString(const FcPattern *pattern, const char *object, int index, FcChar8 **value);
extern int FcPatternGetInteger(const FcPattern *pattern, const char *object, int index, int *value);
extern double FcWeightToOpenTypeDouble(double weight);
extern FcBool FcPatternGetBool(const FcPattern *pattern, const char *object, int index, FcBool *value);

#define FC_RESULT_MATCH 0
#define FC_SLANT_ROMAN 0
#define FC_SLANT_ITALIC 100
#define FC_SLANT_OBLIQUE 110
#define MIN_FC_VERSION 21292
#define MAX_FONTS 100000
#define MAX_AXES 64

typedef struct {
    char tag[5];
    double min;
    double def;
    double max;
} Axis;

typedef struct {
    char *family;
    char *face;
    char *postscript;
    const char *style;
    int weight;
    int italic;
    int oblique;
    Axis *axes;
    size_t axis_count;
} FontFace;

static void free_faces(FontFace *faces, size_t count) {
    if (!faces) return;
    for (size_t i = 0; i < count; ++i) {
        free(faces[i].family);
        free(faces[i].face);
        free(faces[i].postscript);
        free(faces[i].axes);
    }
    free(faces);
}

static char *copy_fc_string(const FcChar8 *value) {
    if (!value) return NULL;
    size_t length = strlen((const char *)value);
    char *copy = (char *)malloc(length + 1);
    if (!copy) return NULL;
    memcpy(copy, value, length + 1);
    return copy;
}

static const char *pattern_string(const FcPattern *pattern, const char *object) {
    FcChar8 *value = NULL;
    if (FcPatternGetString(pattern, object, 0, &value) != FC_RESULT_MATCH || !value) {
        return NULL;
    }
    return (const char *)value;
}

static int pattern_integer(const FcPattern *pattern, const char *object, int fallback) {
    int value = fallback;
    if (FcPatternGetInteger(pattern, object, 0, &value) != FC_RESULT_MATCH) {
        return fallback;
    }
    return value;
}

static unsigned long read_u16(const unsigned char *bytes) {
    return ((unsigned long)bytes[0] << 8) | bytes[1];
}

static unsigned long read_u32(const unsigned char *bytes) {
    return (read_u16(bytes) << 16) | read_u16(bytes + 2);
}

static double read_fixed(const unsigned char *bytes) {
    double value = (double)read_u32(bytes);
    return (value >= 2147483648.0 ? value - 4294967296.0 : value) / 65536.0;
}

static int read_at(FILE *file, unsigned long offset, unsigned char *buffer, size_t length) {
    return offset <= 0x7fffffffUL && fseek(file, (long)offset, SEEK_SET) == 0 &&
           fread(buffer, 1, length, file) == length;
}

/*
 * Read axis ranges from the OpenType fvar table. Fontconfig reports that a font
 * is variable but not its axes. Returns the number of axes, or 0 if the table
 * is missing or malformed, in which case the font is reported as static.
 */
static size_t read_axes(const char *path, int face_index, Axis *axes) {
    unsigned char buffer[20];
    size_t count = 0;
    FILE *file = fopen(path, "rb");
    if (!file) return 0;

    unsigned long font_offset = 0;
    if (!read_at(file, 0, buffer, 12)) goto done;
    if (memcmp(buffer, "ttcf", 4) == 0) {
        if (face_index < 0 || (unsigned long)face_index >= read_u32(buffer + 8)) goto done;
        if (!read_at(file, 12UL + 4UL * (unsigned long)face_index, buffer, 4)) goto done;
        font_offset = read_u32(buffer);
    }
    if (!read_at(file, font_offset, buffer, 12)) goto done;
    unsigned long tables = read_u16(buffer + 4);
    unsigned long fvar = 0;
    for (unsigned long i = 0; i < tables; ++i) {
        if (!read_at(file, font_offset + 12UL + 16UL * i, buffer, 16)) goto done;
        if (memcmp(buffer, "fvar", 4) == 0) {
            fvar = read_u32(buffer + 8);
            break;
        }
    }
    if (fvar == 0 || !read_at(file, fvar, buffer, 12)) goto done;
    unsigned long first = read_u16(buffer + 4);
    unsigned long total = read_u16(buffer + 8);
    unsigned long size = read_u16(buffer + 10);
    if (size < 20 || total == 0 || total > MAX_AXES) goto done;
    for (unsigned long i = 0; i < total; ++i) {
        if (!read_at(file, fvar + first + size * i, buffer, 20)) { count = 0; goto done; }
        Axis axis;
        memcpy(axis.tag, buffer, 4);
        axis.tag[4] = '\0';
        axis.min = read_fixed(buffer + 4);
        axis.def = read_fixed(buffer + 8);
        axis.max = read_fixed(buffer + 12);
        int usable = axis.min <= axis.def && axis.def <= axis.max;
        for (int c = 0; c < 4; ++c) {
            char letter = axis.tag[c];
            if (!((letter >= '0' && letter <= '9') || (letter >= 'A' && letter <= 'Z') ||
                  (letter >= 'a' && letter <= 'z'))) usable = 0;
        }
        for (size_t seen = 0; seen < count; ++seen) {
            if (strcmp(axes[seen].tag, axis.tag) == 0) usable = 0;
        }
        if (usable) axes[count++] = axis;
    }
done:
    fclose(file);
    return count;
}

static int compare_faces(const void *left, const void *right) {
    const FontFace *a = (const FontFace *)left;
    const FontFace *b = (const FontFace *)right;
    int order = strcmp(a->family, b->family);
    if (order != 0) return order;
    order = strcmp(a->face, b->face);
    if (order != 0) return order;
    if (a->weight != b->weight) return a->weight < b->weight ? -1 : 1;
    order = strcmp(a->style, b->style);
    if (order != 0) return order;
    if (!a->postscript && !b->postscript) return 0;
    if (!a->postscript) return -1;
    if (!b->postscript) return 1;
    return strcmp(a->postscript, b->postscript);
}

static void json_string(const char *value) {
    const unsigned char *cursor = (const unsigned char *)(value ? value : "");
    putchar('"');
    while (*cursor) {
        unsigned char character = *cursor++;
        switch (character) {
            case '"': fputs("\\\"", stdout); break;
            case '\\': fputs("\\\\", stdout); break;
            case '\b': fputs("\\b", stdout); break;
            case '\f': fputs("\\f", stdout); break;
            case '\n': fputs("\\n", stdout); break;
            case '\r': fputs("\\r", stdout); break;
            case '\t': fputs("\\t", stdout); break;
            default:
                if (character < 0x20) {
                    printf("\\u%04x", (unsigned int)character);
                } else {
                    putchar((int)character);
                }
        }
    }
    putchar('"');
}

static int json_face(const FontFace *face) {
    fputs("{\"faceName\":", stdout);
    json_string(face->face);
    if (face->postscript) {
        fputs(",\"postScriptName\":", stdout);
        json_string(face->postscript);
    }
    printf(",\"style\":\"%s\",\"weight\":%d,\"italic\":%s,\"oblique\":%s,\"axes\":[",
           face->style, face->weight,
           face->italic ? "true" : "false",
           face->oblique ? "true" : "false");
    for (size_t i = 0; i < face->axis_count; ++i) {
        const Axis *axis = &face->axes[i];
        printf("%s{\"tag\":\"%s\",\"min\":%.10g,\"default\":%.10g,\"max\":%.10g}",
               i ? "," : "", axis->tag, axis->min, axis->def, axis->max);
    }
    fputs("]}", stdout);
    return ferror(stdout) ? 0 : 1;
}

static int emit_json(const FontFace *faces, size_t count) {
    fputs("{\"source\":\"system\",\"platform\":\"linux\",\"provider\":\"linux-fontconfig\",\"families\":[", stdout);

    size_t face_index = 0;
    int first_family = 1;
    while (face_index < count) {
        size_t family_end = face_index + 1;
        while (family_end < count &&
               strcmp(faces[face_index].family, faces[family_end].family) == 0) {
            ++family_end;
        }

        if (!first_family) putchar(',');
        first_family = 0;
        fputs("{\"familyName\":", stdout);
        json_string(faces[face_index].family);
        fputs(",\"faces\":[", stdout);

        int first_face = 1;
        for (size_t i = face_index; i < family_end; ++i) {
            if (i > face_index &&
                strcmp(faces[i].face, faces[i - 1].face) == 0 &&
                faces[i].weight == faces[i - 1].weight &&
                strcmp(faces[i].style, faces[i - 1].style) == 0 &&
                ((!faces[i].postscript && !faces[i - 1].postscript) ||
                 (faces[i].postscript && faces[i - 1].postscript &&
                  strcmp(faces[i].postscript, faces[i - 1].postscript) == 0))) {
                continue;
            }
            if (!first_face) putchar(',');
            first_face = 0;
            if (!json_face(&faces[i])) return 0;
        }
        fputs("]}", stdout);
        face_index = family_end;
    }

    fputs("]}\n", stdout);
    return ferror(stdout) ? 0 : 1;
}

static int collect_faces(FontFace **out_faces, size_t *out_count) {
    FcPattern *query = NULL;
    FcObjectSet *objects = NULL;
    FcFontSet *font_set = NULL;
    FontFace *faces = NULL;
    size_t count = 0;
    int success = 0;

    if (!FcInit()) {
        fputs("Brightdesk Fontconfig: FcInit failed.\n", stderr);
        goto cleanup;
    }
    if (FcGetVersion() < MIN_FC_VERSION) {
        fputs("Brightdesk Fontconfig: version 2.12.92 or newer is required.\n", stderr);
        goto cleanup;
    }

    query = FcPatternCreate();
    objects = FcObjectSetCreate();
    if (!query || !objects) {
        fputs("Brightdesk Fontconfig: unable to allocate query structures.\n", stderr);
        goto cleanup;
    }

    const char *requested_objects[] = {
        "family", "style", "fullname", "postscriptname", "weight", "slant", "variable", "file", "index"
    };
    for (size_t i = 0; i < sizeof(requested_objects) / sizeof(requested_objects[0]); ++i) {
        if (!FcObjectSetAdd(objects, requested_objects[i])) {
            fputs("Brightdesk Fontconfig: unable to build font property selection.\n", stderr);
            goto cleanup;
        }
    }

    font_set = FcFontList(NULL, query, objects);
    if (!font_set || font_set->nfont < 0 || font_set->nfont > MAX_FONTS ||
        (font_set->nfont > 0 && !font_set->fonts)) {
        fputs("Brightdesk Fontconfig: font enumeration failed or exceeded the safety limit.\n", stderr);
        goto cleanup;
    }

    faces = (FontFace *)calloc((size_t)font_set->nfont, sizeof(FontFace));
    if (font_set->nfont > 0 && !faces) {
        fputs("Brightdesk Fontconfig: unable to allocate font result buffer.\n", stderr);
        goto cleanup;
    }

    for (int i = 0; i < font_set->nfont; ++i) {
        const FcPattern *pattern = font_set->fonts[i];
        const char *family = pattern_string(pattern, "family");
        const char *style_name = pattern_string(pattern, "style");
        const char *full_name = pattern_string(pattern, "fullname");
        const char *postscript_name = pattern_string(pattern, "postscriptname");
        if (!family || !*family) continue;

        /*
         * Fontconfig lists a variable font three ways: its default face, an
         * entry marked variable, and one entry per named instance (the upper
         * index bits). Keep the default face, which has the proper full name,
         * and give it the axis ranges that cover all the others.
         */
        Axis axes[MAX_AXES];
        size_t axis_count = 0;
        int index = pattern_integer(pattern, "index", 0);
        FcBool variable = 0;
        const char *file = pattern_string(pattern, "file");
        if (FcPatternGetBool(pattern, "variable", 0, &variable) != FC_RESULT_MATCH) variable = 0;
        if (file) axis_count = read_axes(file, index & 0xffff, axes);
        if (axis_count > 0 && (variable || (index >> 16) != 0)) continue;

        int slant = pattern_integer(pattern, "slant", FC_SLANT_ROMAN);
        int fc_weight = pattern_integer(pattern, "weight", 80);
        double open_type_weight = FcWeightToOpenTypeDouble((double)fc_weight);
        if (!isfinite(open_type_weight) ||
            open_type_weight < 1.0 || open_type_weight > 1000.0) {
            continue;
        }

        int italic = slant == FC_SLANT_ITALIC;
        int oblique = slant == FC_SLANT_OBLIQUE;
        const char *face_name = full_name && *full_name
            ? full_name
            : (style_name && *style_name ? style_name : family);

        FontFace candidate;
        memset(&candidate, 0, sizeof(candidate));
        candidate.family = copy_fc_string((const FcChar8 *)family);
        candidate.face = copy_fc_string((const FcChar8 *)face_name);
        candidate.postscript = postscript_name && *postscript_name
            ? copy_fc_string((const FcChar8 *)postscript_name)
            : NULL;
        candidate.style = italic ? "italic" : (oblique ? "oblique" : "normal");
        candidate.weight = (int)lround(open_type_weight);
        for (size_t a = 0; a < axis_count; ++a) {
            if (strcmp(axes[a].tag, "wght") == 0) candidate.weight = (int)lround(axes[a].def);
        }
        candidate.italic = italic;
        candidate.oblique = oblique;

        if (candidate.weight < 1 || candidate.weight > 1000) {
            free(candidate.family);
            free(candidate.face);
            free(candidate.postscript);
            continue;
        }
        if (axis_count > 0) {
            candidate.axes = (Axis *)malloc(axis_count * sizeof(Axis));
            if (!candidate.axes) {
                free(candidate.family);
                free(candidate.face);
                free(candidate.postscript);
                fputs("Brightdesk Fontconfig: memory allocation failed.\n", stderr);
                goto cleanup;
            }
            memcpy(candidate.axes, axes, axis_count * sizeof(Axis));
            candidate.axis_count = axis_count;
        }
        if (!candidate.family || !candidate.face ||
            (postscript_name && *postscript_name && !candidate.postscript)) {
            free(candidate.family);
            free(candidate.face);
            free(candidate.postscript);
            free(candidate.axes);
            fputs("Brightdesk Fontconfig: memory allocation failed.\n", stderr);
            goto cleanup;
        }
        faces[count++] = candidate;
    }

    qsort(faces, count, sizeof(FontFace), compare_faces);
    *out_faces = faces;
    *out_count = count;
    faces = NULL;
    success = 1;

cleanup:
    free_faces(faces, count);
    if (font_set) FcFontSetDestroy(font_set);
    if (objects) FcObjectSetDestroy(objects);
    if (query) FcPatternDestroy(query);
    return success;
}

int main(int argc, char **argv) {
    (void)argv;
    if (argc != 1) {
        fputs("Usage: brightdesk-fontconfig-discovery\n", stderr);
        return EXIT_FAILURE;
    }

    FontFace *faces = NULL;
    size_t count = 0;
    if (!collect_faces(&faces, &count)) return EXIT_FAILURE;
    int emitted = emit_json(faces, count);
    free_faces(faces, count);
    if (!emitted) {
        fputs("Brightdesk Fontconfig: failed to write JSON output.\n", stderr);
        return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
}
