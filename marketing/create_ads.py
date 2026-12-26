from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
P=Path(__file__).resolve().parent
W,H=1080,1350
INK='#131b25'; BLUE='#203bb4'; NAVY='#172238'; LIME='#d9fb6d'; WHITE='#ffffff'; MUTED='#66717e'; LINE='#e2e7ec'; BG='#f4f6f9'
FONT='/usr/share/fonts/truetype/artifacts/inter/Inter_'
def font(n,b=False):return ImageFont.truetype(FONT+('700Bold' if b else '400Regular')+'.ttf',n)
def txt(d,x,y,t,n,c=INK,b=False):d.text((x,y),t,font=font(n,b),fill=c)
def box(d,x,y,w,h,c,r=14,outline=None,width=1):d.rounded_rectangle((x,y,x+w,y+h),radius=r,fill=c,outline=outline,width=width)
def centered(d,x,y,w,t,n,c=INK,b=False):txt(d,x+(w-d.textlength(t,font=font(n,b)))/2,y,t,n,c,b)
def brand(d,x,y,white=False):
 box(d,x,y,46,46,BLUE,10); centered(d,x,y+5,46,'C.',29,WHITE,True);txt(d,x+60,y+8,'Catalog Studio',26,WHITE if white else INK,True)
def watch(d,x,y,w,h):
 cx=x+w/2;cy=y+h/2;w0=h*.28;d.rounded_rectangle((cx-w0/2,y+h*.07,cx+w0/2,y+h*.93),radius=12,fill='#677d71')
 d.rounded_rectangle((cx-h*.32,cy-h*.28,cx+h*.32,cy+h*.28),radius=18,fill='#a5b6a8')
 d.ellipse((cx-h*.23,cy-h*.23,cx+h*.23,cy+h*.23),fill='#29493d')
 d.line((cx,cy-h*.15,cx,cy,cx+h*.11,cy+h*.06),fill=WHITE,width=4)
def tote(d,x,y,w,h):
 cx=x+w/2;d.arc((cx-h*.19,y+h*.13,cx+h*.19,y+h*.48),180,360,fill='#715e45',width=9);d.polygon([(cx-h*.29,y+h*.37),(cx+h*.29,y+h*.37),(cx+h*.24,y+h*.84),(cx-h*.24,y+h*.84)],fill='#c0a684')
 d.line((cx-h*.16,y+h*.46,cx-h*.16,y+h*.72),fill='#a18a6c',width=3)
def hoodie(d,x,y,w,h):
 cx=x+w/2;cy=y+h*.5;d.polygon([(cx-h*.13,y+h*.18),(cx-h*.33,y+h*.28),(cx-h*.43,y+h*.58),(cx-h*.28,y+h*.64),(cx-h*.22,y+h*.47),(cx-h*.22,y+h*.82),(cx+h*.22,y+h*.82),(cx+h*.22,y+h*.47),(cx+h*.28,y+h*.64),(cx+h*.43,y+h*.58),(cx+h*.33,y+h*.28),(cx+h*.13,y+h*.18)],fill='#505d72')
 d.ellipse((cx-h*.17,y+h*.1,cx+h*.17,y+h*.38),fill='#455267');d.arc((cx-h*.1,y+h*.15,cx+h*.1,y+h*.37),0,180,fill='#95a2b5',width=4)
def phone(d,x,y,w,h):
 box(d,x,y,w,h,'#101925',36); box(d,x+10,y+10,w-20,h-20,WHITE,28)
 tx=x+32;tw=w-64;txt(d,tx,y+31,'NORTHSIDE GOODS',17,BLUE,True)
 txt(d,tx,y+61,'Browse products',30,INK,True);txt(d,tx,y+105,'3 items available',15,MUTED)
 box(d,tx,y+139,tw,34,BG,6,LINE);txt(d,tx+10,y+147,'Search products',13,MUTED)
 cw=(tw-13)//2;rowY=y+187
 for idx,(name,price,drawer,col) in enumerate([('Canvas tote','$15.50',tote,'#eee9e0'),('Classic watch','$42.00',watch,'#e8e9e5'),('Navy hoodie','$28.00',hoodie,'#e8ebf3')]):
  px=tx+(idx%2)*(cw+13);py=rowY+(idx//2)*184
  box(d,px,py,cw,172,WHITE,8,LINE);box(d,px+1,py+1,cw-2,94,col,8);drawer(d,px,py,cw,93)
  txt(d,px+9,py+103,name,13,INK,True);txt(d,px+9,py+123,price,14,INK,True);box(d,px+9,py+145,cw-18,19,BLUE,4);centered(d,px+9,py+147,cw-18,'View product',10,WHITE,True)
 txt(d,tx,y+h-45,'Example storefront',13,MUTED)
# 1: problem-first
im=Image.new('RGB',(W,H),NAVY);d=ImageDraw.Draw(im)
brand(d,64,55,True); box(d,790,56,226,44,LIME,22);centered(d,790,65,226,'FREE PILOT',21,NAVY,True)
txt(d,63,151,'Stop sending',75,WHITE,True);txt(d,63,242,'20 product photos.',75,WHITE,True)
txt(d,63,349,'Send one link.',73,LIME,True)
# left compact cards demonstrating benefit
for top,head,sub in [(493,'Add your photos','AI helps draft listings.'),(649,'Set your price','You review every detail.'),(805,'Publish your shop','Share one storefront link.')]:
 box(d,65,top,428,137,'#24324a',13);txt(d,87,top+23,head,30,WHITE,True);txt(d,87,top+70,sub,22,'#c5d0df')
phone(d,530,484,483,619)
txt(d,65,1020,'Made for sellers',34,WHITE,True);txt(d,65,1068,'who sell directly.',34,WHITE,True)
box(d,65,1160,950,101,LIME,14);centered(d,65,1180,950,'Join the free 5-product pilot',37,NAVY,True)
centered(d,65,1284,950,'Product screenshots illustrated • pilot launching after testing',19,'#b8c3d4')
im.save(P/'Ad-01-One-Link.png')
# 2: workflow-focused on simple real UI feature show
im=Image.new('RGB',(W,H),BG);d=ImageDraw.Draw(im);brand(d,64,55);box(d,794,56,222,44,WHITE,22,LINE);centered(d,794,66,222,'EARLY ACCESS',19,BLUE,True)
txt(d,63,151,'Your photos.',78,INK,True);txt(d,63,242,'Your own shop.',78,BLUE,True)
txt(d,66,354,'No website design to learn.',33,MUTED)
# actual UI-derived illustrative editor layout
box(d,64,432,952,520,WHITE,18,LINE,2);txt(d,92,460,'Add product',32,INK,True);txt(d,92,505,'Photo',19,MUTED,True)
box(d,92,540,312,242,'#eee9e0',12);tote(d,92,540,312,242)
box(d,92,797,312,64,WHITE,9,BLUE,2);centered(d,92,816,312,'Draft with AI',24,BLUE,True)
txt(d,438,505,'Title',20,MUTED,True);box(d,438,537,548,61,BG,8,LINE);txt(d,454,553,'Canvas tote',27,INK,True)
txt(d,438,620,'Description',20,MUTED,True);box(d,438,651,548,83,BG,8,LINE);txt(d,454,666,'Canvas bag with two handles.',22,INK)
txt(d,438,754,'Price (USD)',20,MUTED,True);box(d,438,785,212,59,BG,8,LINE);txt(d,454,800,'$15.50',27,INK,True)
txt(d,674,754,'Status',20,MUTED,True);box(d,674,785,312,59,'#e9edff',8);txt(d,690,801,'Available',25,BLUE,True)
box(d,438,862,548,61,BLUE,8);centered(d,438,877,548,'Save product',23,WHITE,True)
txt(d,85,971,'Illustrative product editor',19,MUTED)
for x,num,label in [(64,'01','Upload a photo'),(394,'02','Review the draft'),(724,'03','Publish & share')]:
 txt(d,x,1033,num,20,BLUE,True);txt(d,x,1065,label,25,INK,True)
box(d,64,1149,952,110,BLUE,13);centered(d,64,1176,952,'Join the free pilot',39,WHITE,True)
centered(d,64,1282,952,'5 products planned free · No card needed · Coming after testing',19,MUTED)
im.save(P/'Ad-02-Photo-to-Shop.png')
