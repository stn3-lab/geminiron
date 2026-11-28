/** esbuild's `?inline` CSS import resolves to a string at build time. */
declare module "*.css?inline" {
  const css: string;
  export default css;
}
