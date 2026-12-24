// This repository and its logs are public, and the WhatsApp libraries can print
// key material or phone numbers. Import this first: it silences every library
// and leaves `say` as the only way to write a line.
const write = process.stdout.write.bind(process.stdout);
export const say = (line) => write(`${line}\n`);

for (const method of ['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'table']) console[method] = () => {};
process.stdout.write = () => true;
process.stderr.write = () => true;

const die = (kind) => (error) => {
  // The class name and code only: messages can hold numbers or keys.
  say(`${kind}: ${error?.name || 'Error'} ${error?.output?.statusCode || error?.code || ''}`);
  process.exit(1);
};
process.on('uncaughtException', die('crash'));
process.on('unhandledRejection', die('rejection'));
