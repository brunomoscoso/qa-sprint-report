/** Saída concisa por defeito; detalhes técnicos com --verbose. */
export const logger = {
  info(message: string) { console.log(message); },
  warn(message: string) { console.warn(`AVISO | ${message}`); },
  error(message: string) { console.error(`ERRO | ${message}`); },
  debug(message: string) {
    if (process.argv.includes('--verbose')) console.log(`DEBUG | ${message}`);
  },
};
