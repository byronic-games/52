// Build the Pips app icons, launch screens and share cards with local Playwright.
// node tools/build-brand.cjs --preview /tmp/pips-art
// node tools/build-brand.cjs --write pair
// node tools/build-brand.cjs --android pair
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname,"..");
const [action,arg] = process.argv.slice(2);
const preview = action === "--preview";
if (!arg || !["--preview","--write","--android"].includes(action)) throw Error("Specify --preview folder, --write icon or --android icon");
const dir = preview ? path.resolve(arg) : root;
const save = (name,data)=>{
  const file=path.join(dir,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,data);
};
const read = file=>fs.readFileSync(path.join(root,file),"utf8");
const svgURL = svg=>"data:image/svg+xml;base64,"+Buffer.from(svg).toString("base64");
const font = fs.readFileSync(path.join(root,"images/fonts/fredoka.woff2")).toString("base64");
const base = `<meta charset="utf-8"><style>
  @font-face{font-family:Fredoka;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:300 700}
  *{box-sizing:border-box}html,body{margin:0;padding:0;overflow:hidden}
  body{font:500 16px/1.1 Fredoka,sans-serif;color:#183b65;background:#dbf1fc}img{display:block}
</style>`;

// ICO entries hold the exact PNGs used for small browser tabs.
function makeIco(pictures) {
  const header = Buffer.alloc(6 + 16*pictures.length);
  header.writeUInt16LE(1,2);
  header.writeUInt16LE(pictures.length,4);
  let location = header.length;
  pictures.forEach(({size,data},i)=>{
    const index=6+16*i;
    header[index]=header[index+1]=size;
    header.writeUInt16LE(1,index+4);
    header.writeUInt16LE(32,index+6);
    header.writeUInt32LE(data.length,index+8);
    header.writeUInt32LE(location,index+12);
    location+=data.length;
  });
  return Buffer.concat([header,...pictures.map(p=>p.data)]);
}

async function main(){
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({deviceScaleFactor:1,serviceWorkers:"block"});
    await page.route("**/*",r=>r.abort());
    await page.addScriptTag({content:read("js/pips.js")});
    await page.addScriptTag({content:read("js/pips-backs.js")});
    await page.addScriptTag({content:read("tools/pips-art.js")});
    const art = await page.evaluate(()=>Object.entries(PipsArt.designs).map(([id,{name}])=>
      ({id,name,svg:PipsArt.icon(id),safe:PipsArt.icon(id,true)})));
    const selected = preview ? art[0] : art.find(a=>a.id===arg);
    if(!selected)throw Error("Use "+art.map(a=>a.id).join(", "));
    const hero = await page.evaluate(()=>({
      ace:Pips.face("A","♥",true), back:PipsBack.render({id:"classic"}),
      stars:[[91,138,24,"#ffbe24"],[493,95,28,"#fffef8"],[553,310,17,"#ff4e61"],
        [823,60,25,"#ffd237"],[1126,97,15,"#ff5b77"],[1128,475,25,"#fffef8"],
        [772,568,24,"#ffba24"],[87,500,13,"#ff4e61"],[432,551,14,"#fffef8"]]
        .map(a=>PipsArt.star(...a)).join(""),
    }));
    async function draw(width,height,body,omitBackground=false) {
      await page.setViewportSize({width,height});
      await page.setContent(base+body);
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all(Array.from(document.images,i=>i.decode()));
      });
      return page.screenshot({type:"png",animations:"disabled",omitBackground});
    }
    if (action === "--android") {
      const { foreground, mono } = await page.evaluate(id => {
        const pack = content => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${content}</svg>`;
        return { foreground:pack(PipsArt.designs[id].motif), mono:pack(PipsArt.logotype("white","white")) };
      }, selected.id);
      const inset = async (size,svg,scale,rounding) => {
        const w = Math.round(size*scale);
        return draw(size,size,`<style>body{background:transparent;display:grid;place-items:center;height:100vh}</style>
          <img src="${svgURL(svg)}" width="${w}" height="${w}" style="border-radius:${rounding}%">`,true);
      };
      const res = "android/app/src/main/res/";
      // Android masks the centre 72dp of each 108dp adaptive layer.
      for (const [density,factor] of Object.entries({mdpi:1,hdpi:1.5,xhdpi:2,xxhdpi:3,xxxhdpi:4})) {
        const dest = res+"mipmap-"+density+"/ic_launcher";
        save(dest+".png",await inset(48*factor,selected.svg,.92,23));
        save(dest+"_round.png",await inset(48*factor,selected.safe,1,50));
        save(dest+"_foreground.png",await inset(108*factor,foreground,.56,0));
        save(dest+"_monochrome.png",await inset(108*factor,mono,.57,0));
      }
      console.log("Rendered Android launcher and themed icon layers for",selected.name);
      return;
    }
    const square=(size,svg)=>draw(size,size,`<img width="${size}" height="${size}" src="${svgURL(svg)}">`);
    const favicon=read("icon.svg");
    const web="images/icons/";
    const pictures=[];
    for (const size of [16,32,48,64]){
      const data=await square(size,favicon);
      pictures.push({size,data});
      if(size<48) save(web+"favicon-"+size+".png",data);
    }
    save("favicon.ico",makeIco(pictures));
    if(preview){
      for(const {id,svg} of art){
        save(id+".svg",svg);
        save(id+".png",await square(1024,svg));
      }
      const cells=art.map(({name,svg})=>`<section>
        <img width="166" height="166" src="${svgURL(svg)}">
        <div><img width="60" height="60" src="${svgURL(svg)}"><span>${name}</span></div>
      </section>`).join("");
      save("iOS.png",await draw(930,724,`<style>
        main{padding:20px 24px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
        section{border-radius:30px;display:grid;justify-items:center;align-content:center;gap:18px;background:#fffef8;height:292px}
        section img{border-radius:23%;box-shadow:0 2px 0 #12385b19,0 0 0 1px #183b6515}
        section div,footer{display:flex;align-items:center;gap:14px;font-size:23px;font-weight:600}
        footer{height:64px;justify-content:center;font-size:21px;gap:18px}
        footer span{font-weight:500;font-size:18px}
      </style><main>${cells}</main><footer>Browser tab
      <img width="16" height="16" src="${svgURL(favicon)}"><span>16px</span>
      <img width="32" height="32" src="${svgURL(favicon)}"><span>32px</span>
      <img width="48" height="48" src="${svgURL(favicon)}"><span>48px</span></footer>`));
    }
    save(web+"app.svg",selected.svg+"\n");
    save(web+"icon-192.png",await square(192,selected.svg));
    save(web+"icon-512.png",await square(512,selected.svg));
    save(web+"apple-touch-icon.png",await square(180,selected.svg));
    save(web+"icon-maskable-512.png",await square(512,selected.safe));
    const ios="ios/App/App/Assets.xcassets/";
    save(ios+"AppIcon.appiconset/AppIcon-512@2x.png",await square(1024,selected.svg));
    const launch = await draw(2732,2732,`<style>body{display:grid;place-items:center;height:100vh}img{border-radius:23%}</style>
      <img src="${svgURL(selected.svg)}" width="312" height="312">`);
    for(const suffix of ["","-1","-2"])save(ios+"Splash.imageset/splash-2732x2732"+suffix+".png",launch);
    for (const daily of [false,true]) {
      const copy = daily ? "Can you beat<br>the Daily?" : "Can you clear<br>the deck?";
      const pageBody=`<style>
        body{width:1200px;height:630px;background:${daily?"#225dda":"#dbf1fc"};color:${daily?"#fffdf6":"#16365d"}}
        .stars{position:absolute;inset:0}
        .logo{position:absolute;left:154px;top:90px;transform:rotate(-6deg);line-height:.93;
          font-size:238px;font-weight:700;letter-spacing:-10px;text-shadow:0 14px ${daily?"#153b9d":"#a3cfe2"}}
        .logo span{display:inline-block;transform:rotate(-6deg)}
        .logo i{display:inline-block;font-style:normal;transform:rotate(12deg) translateX(4px);
          color:${daily?"#ffd047":"#ef384f"};text-shadow:0 14px ${daily?"#d88215":"#fb99a4"}}
        .question{position:absolute;left:49px;top:366px;width:515px;text-align:center;
          font-weight:600;line-height:1.02;font-size:69px;letter-spacing:-1px}
        .pip-face,.pip-back{position:absolute;width:284px;height:397.6px;border-radius:39px}
        .pip-face{background:#fffef7;left:589px;top:106px;transform:rotate(-13deg);
          box-shadow:0 13px ${daily?"#123e9f":"#9fc7d8"}}
        .pip-back{left:815px;top:108px;transform:rotate(12deg);
          box-shadow:0 13px ${daily?"#f49913":"#174bb9"};${daily?"background:#ffcf39!important":""}}
      </style><svg class="stars" viewBox="0 0 1200 630">${hero.stars}</svg>
      <div class="logo"><span>5</span>2<i>!</i></div>
      <div class="question">${copy}</div>${hero.ace}${hero.back}`;
      save("images/share/"+(daily?"daily":"play")+".png",await draw(1200,630,pageBody));
    }
    console.log("Rendered",selected.name,"in",dir);
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1});
