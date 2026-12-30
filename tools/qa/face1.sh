#!/bin/bash
# face1.sh PREFIX 'JSON list of [face, skin index, extra spec]' : each woman large, front and three-quarter
node -e '
const L=JSON.parse(process.argv[1]);const skins=[0x5f3c2d,0x6a4432,0x764c37,0x82543c,0x8e5d43,0x9a674a,0xa57152,0xb07c5c],lips=[[0xb5705f,0x4a231b,.75],[0xc2606a,0x471720,.8],[0x96323f,0x350d15,.65],[0xd29482,0x5a2c21,.9],[0xa35f52,0x6e392f,.4]];
const tint=(a,b,k)=>{let o=0;for(const s of [16,8,0])o|=Math.round(((a>>s)&255)*(1-k)+((b>>s)&255)*k)<<s;return o};
const roles=L.map(([f,s,x={}],i)=>{const l=lips[(x.lip??i)%5];return ["spec",{sex:"female",height:1.66,build:[0,0,0],face:Array.isArray(f)?f:[f,f,0],skin:skins[s],lips:tint(l[0],skins[s],.3),liner:l[1],shine:l[2],brow:i%4,makeup:{liner:.7,shadow:[0x4a2a22,.3],blush:[0xa03c34,.25],light:.5},hair:{id:"none",color:0x15100d},wear:[{id:"tank",a:0xf1efe9}],...x}]});
const n=L.length;console.log(JSON.stringify({sets:[0,.62].map(t=>({roles,turn:t,gap:.27,hour:10,cam:[[0,1.555,1.5,0,1.555,0,+(process.env.FOV||10.4)]]}))}))' "$2" > $1.json
