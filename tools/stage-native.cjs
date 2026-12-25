// Bundle the same player assets on iOS and Android. The Daily share URL opens
// the web beta so recipients can play without installing a native app.
const fs = require("node:fs");
const path = require("node:path");
const { stage } = require("./build-beta.cjs");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "www");
if (require("../capacitor.config.json").webDir !== "www" || fs.lstatSync(output, {throwIfNoEntry:false})?.isSymbolicLink()) {
  throw new Error("Expected the generated www folder in the 52! project.");
}
const temp = fs.mkdtempSync(path.join(root, ".native-"));
try {
  stage(temp, true);
  fs.rmSync(output, { recursive:true, force:true });
  fs.renameSync(temp, output);
} finally {
  fs.rmSync(temp, { recursive:true, force:true });
}
