// Original procedural aerial short. World-space height field and parametric balloon envelopes.
#include <cmath>
#include <algorithm>
#include <cstdio>
#include <cstdlib>
using namespace std;
struct C{float r,g,b; C operator+(C a)const{return {r+a.r,g+a.g,b+a.b};} C operator*(float f)const{return {r*f,g*f,b*f};}};
float sat(float v){return clamp(v,0.f,1.f);}
C mix(C a,C b,float f){f=sat(f);return a*(1-f)+b*f;}
constexpr int W=960,H=540,N=2048;
unsigned char out[H][W][3];C pix[H][W];float zbuf[H][W];
float ht[N][N],noise[512][512];
float n(float x,float y){int i=floor(x),j=floor(y);x-=i;y-=j;x*=x*(3-2*x);y*=y*(3-2*y);
auto at=[](int a,int b){return noise[a&511][b&511];};
return (at(i,j)*(1-x)+at(i+1,j)*x)*(1-y)+(at(i,j+1)*(1-x)+at(i+1,j+1)*x)*y;}
float terrain(float x,float y){float h=0,a=1;for(int k=0;k<8;k++){h+=a*(1-abs(n(x,y)*2-1));a*=.49;x=x*2.08+41;y=y*2.08-3;}return h;}
int main(int argc,char**argv){
int s=atoi(argv[1]);srand(94+s);
for(auto& r:noise)for(auto& v:r)v=rand()/float(RAND_MAX);
for(int j=0;j<N;j++)for(int i=0;i<N;i++)ht[j][i]=powf(terrain(i*.006,j*.006),2)*38-26+2*n(i*1.6,j*1.6);
float scale[]={0,1,.6,1.2,.9,1.7,.5},sun[]={0,.73,.22,.59,.43,.83,.5},pitch[]={0,172,112,280,230,202,160},size[]={0,81,35,147,54,208,26};
float sx=sun[s]*W,horizon=pitch[s],sy=horizon-54;
C haze={255,190,126},sky={58,99,131},shadow={23,34,48},lit={209,126,69};
if(s==2||s==5){sky={37,73,102};haze={246,149,103};shadow={15,31,46};lit={187,87,52};}
if(s==4||s==6){sky={36,91,129};haze={255,221,167};lit={207,156,98};}
for(int f=0;f<(argc>2?1:150);f++){
float t=f/150.f-.5,vx=1000+t*scale[s]*72,vy=1930-t*68,alt=104+15*s-13*t;
for(int x=0;x<W;x++){
float dx=(x-W/2.f)/745,glow=exp(-abs(x-sx)/280);
int top=H;
for(float z=32;z<1870;z+=.55+z*.0014){
float ix=vx+dx*z,iy=vy-z;int i=ix,j=iy;if(i<3||i>N-4||j<3)continue;
float a=ix-i,b=iy-j;
float h=(ht[j][i]*(1-a)+ht[j][i+1]*a)*(1-b)+(ht[j+1][i]*(1-a)+ht[j+1][i+1]*a)*b;
int y=clamp(int(horizon+(alt-h)*745/z),0,H);
if(y>=top)continue;
float nx=(ht[j][i-1]-ht[j][i+1])*.5,ny=(ht[j-1][i]-ht[j+1][i])*.5,light=sat((nx*(sun[s]-.5)*2-ny+.22)/sqrtf(1+nx*nx+ny*ny));
C rock=mix(shadow,lit,light*.87);if(h>93)rock=mix(rock,mix({114,117,131},{255,224,190},light),(h-93)*.081);
float fog=1-exp(-z*.00118*(1+max(0.f,55-h)*.012));
C c=mix(rock,mix({144,145,159},haze,glow+.23),fog)+C{64,30,7}*(glow*glow*fog);
for(int k=y;k<top;k++){pix[k][x]=c;zbuf[k][x]=z;}top=y;if(!top)break;
}
for(int y=0;y<top;y++){
float d=hypotf(x-sx,y-sy);float k=sat((horizon-y)/320);
C c=mix(haze,sky,powf(k,.73));
float cloud=n(x*.004+t*.13,y*.039)*.68+n(x*.012,y*.08)*.22+n(x*.07,y*.23)*.1;
c=mix(c,{255,211,162},sat((cloud-.55)*3)*.65);
pix[y][x]=c+C{124,99,64}*(exp(-d/89)+.42*exp(-d/260)+sat(22-d)*2);zbuf[y][x]=1e6;
}}
for(int u=21;u>=0;u--){
float r=u?3+26.f/(.7+u*.36):size[s]*(1+.17*t);
float d=11500/r,px=u?fmodf(1251.3*u+77*s,1120)-70:W*(s==1?.39:s==3?.68:s==5?.29:.52);
px-=t*r*(s%2?1:-1)*.92;
float py=u?horizon+sin(u*8.34+s)*102+13: H*(s==5?.34:s==3?.36:.405);py+=r*(.035*sin(t*4+u)-.22*t);
for(int y=max(0,int(py-r));y<min(H,int(py+1.79*r));y++)for(int x=max(0,int(px-r));x<min(W,int(px+r));x++){
if(zbuf[y][x]<d*.55)continue;float v=(y-py)/r,xx=(x-px)/r;if(v<=-1)continue;
C c=shadow*.55;
if(v<1.46){
float radius=v<.32?sqrtf(1-v*v):.9474-(v-.32)*(.34+.33*(v-.32));
if(abs(xx)>radius)continue;
float theta=asin(clamp(xx/radius,-1.f,1.f)),q=theta*4.456+u+t*.6,fold=q-floor(q);
float light=.16+.72*sat((sx>px?1:-1)*xx*.9-.6*v+.12)+.09*sin(fold*3.14159);
int stripe=(int)floor(q+100);
C base=(s+u)%3==0?C{240,68,31}:C{255,150,22};
if(stripe%4==0)base={255,222,159};
if(stripe%7==0||v>1.31||v<-.94||(v>.83&&v<.87))base={29,44,55};
if(fold<.032)light*=.63;
c=base*light+C{43,16,6}*(1-light);
if(abs(xx)/radius>.97&&xx*(sx-px)>0)c=c+C{112,84,47};
}else if(v<1.64){if(abs(abs(xx)-(.104-(v-1.46)*.26))>.009)continue;}
else if(abs(xx)>.072)continue;
pix[y][x]=mix(c,haze,1-exp(-d*.00039));zbuf[y][x]=d*.55;
}}
for(int y=0;y<H;y++)for(int x=0;x<W;x++){
float vign=1-.18*(pow((x-480)/480.,2)+pow((y-270)/270.,2));C c=pix[y][x]*vign;float g=rand()/float(RAND_MAX)*4-2;
for(int k=0;k<3;k++)out[y][x][k]=clamp((&c.r)[k]+g,0.f,255.f);}
fwrite(out,1,sizeof(out),stdout);
}}
