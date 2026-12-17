// bun scripts/campaign-videos/build.ts → scripts/campaign-videos/out/entry.js
const here = import.meta.dir;
const result = await Bun.build({
  entrypoints: [`${here}/entry.ts`],
  outdir: `${here}/out`,
  minify: true,
  target: "browser",
  plugins: [
    {
      name: "no-react",
      setup(b) {
        b.onResolve({ filter: /^react(\/.*)?$/ }, () => ({ path: `${here}/react-stub.js` }));
        b.onResolve({ filter: /^@\// }, (a) => ({
          path: Bun.resolveSync(`${here}/../../src/${a.path.slice(2)}`, here),
        }));
      },
    },
  ],
});
if (!result.success) {
  console.error(result.logs);
  process.exit(1);
}
console.log("bundle ok");
