import sys; from PIL import Image,ImageDraw
src,out,x0,y0,x1,y1,z,step=sys.argv[1],sys.argv[2],*map(float,sys.argv[3:9])
im=Image.open(src).convert('RGB').crop((int(x0),int(y0),int(x1),int(y1))); im=im.resize((int(im.width*z),int(im.height*z)),Image.LANCZOS); d=ImageDraw.Draw(im)
v=(x0//step+1)*step
while v<x1: X=(v-x0)*z; d.line((X,0,X,im.height),fill=(255,0,120),width=1); d.text((X+2,2),str(int(v)),fill=(0,80,255)); v+=step
v=(y0//step+1)*step
while v<y1: Y=(v-y0)*z; d.line((0,Y,im.width,Y),fill=(255,0,120),width=1); d.text((2,Y+1),str(int(v)),fill=(0,80,255)); v+=step
im.save(out)
