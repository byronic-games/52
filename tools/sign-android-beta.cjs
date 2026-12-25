// Sign only the sideloadable beta. On this Mac the key lives outside the
// repository and the matching password is stored in the user's login Keychain.
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const root = path.join(__dirname, "../android/app/build/outputs/apk/beta");
const meta = JSON.parse(fs.readFileSync(path.join(root,"output-metadata.json")));
const app = "com.onelifeleft.fiftytwo.beta";
if (meta.applicationId !== app || meta.variantName !== "beta" || meta.elements.length !== 1) {
  throw Error("Expected a single 52! friends APK.");
}
const { outputFile, versionName, versionCode } = meta.elements[0];
const source = path.join(root, outputFile);
const target = path.join(root, `52-friends-${versionName}-${versionCode}.apk`);
const dir = path.join(os.homedir(), ".android", "52-friends");
const key = path.join(dir, "52-beta.p12");
const alias = "52-friends";
const service = app + ".signing";
const init = process.argv.includes("--init");

function run(tool, args, options = {}) {
  const p = spawnSync(tool, args, {encoding:"utf8", stdio:["pipe","pipe","pipe"], ...options});
  if (p.error || p.status !== 0) throw Error(`${tool} failed (${p.error?.code || p.status})`);
  return p.stdout.trim();
}

function password() {
  if (process.env.PIPS_BETA_PASSWORD && !init) return process.env.PIPS_BETA_PASSWORD;
  if (process.platform !== "darwin") throw Error("Set PIPS_BETA_PASSWORD and provide the existing 52! beta keystore.");
  const read = () => run("/usr/bin/security", ["find-generic-password","-a",alias,"-s",service,"-w"]);
  if (!init) return read();
  if (fs.existsSync(key)) throw Error("A beta key already exists. Run without --init.");
  const secret = randomBytes(32).toString("hex");
  // Send the password through stdin. Never put it in shell arguments or logs.
  run("/usr/bin/security", ["-i"], {input:`add-generic-password -a ${alias} -s ${service} -w ${secret}\n`});
  if (read() !== secret) throw Error("Could not verify a new Keychain item. Existing entries were left untouched.");
  return secret;
}

run("zipalign", ["-c","-P","16","4",source]);
if (!init && !fs.existsSync(key)) throw Error("Missing beta signing key. Use --init only for the first build on the signing Mac.");
const secret = password();
if (!secret) throw Error("Empty password");
if (init) {
  fs.mkdirSync(dir, {recursive:true,mode:0o700});
  process.umask(0o077);
  run("keytool",["-genkeypair","-keystore",key,"-storetype","PKCS12","-alias",alias,
    "-keyalg","RSA","-keysize","3072","-validity","10000","-dname","CN=52! Friends, O=One Life Left Ltd., C=GB",
    "-storepass:env","PIPS_BETA_PASSWORD","-noprompt"],{env:{...process.env,PIPS_BETA_PASSWORD:secret}});
}
const unsigned = run("aapt",["dump","badging",source]);
if (!unsigned.includes(`package: name='${app}'`) || unsigned.includes("application-debuggable")) throw Error("Unexpected package or debuggable APK.");
run("apksigner",["sign","--ks",key,"--ks-type","PKCS12","--ks-key-alias",alias,"--ks-pass","stdin",
  "--v4-signing-enabled","false","--out",target,source],{input:secret+"\n"});
const verified = run("apksigner",["verify","--verbose","--print-certs",target]);
run("zipalign", ["-c","-P","16","4",target]);
console.log(verified.split("\n").filter(line=>/using v[23] scheme|certificate DN/.test(line)).join("\n"));
console.log("Signed and verified",target);
