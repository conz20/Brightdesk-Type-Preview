const required = 'v26.14.0';
if (process.version !== required) {
  console.error(`Brightdesk Type Preview requires Node.js ${required}; found ${process.version}.`);
  process.exitCode = 1;
} else {
  console.log(`Node.js ${process.version} verified.`);
}
