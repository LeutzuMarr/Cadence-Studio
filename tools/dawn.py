"""Original 120 BPM instrumental, deterministic stereo mix."""
import numpy as np,wave
rng=np.random.default_rng(42)
R=32000
out=np.zeros((24*R,2))
def put(s,a,p=.5):
 i=int(s*R)
 if i>=len(out):return
 n=min(len(a),len(out)-i)
 out[i:i+n]+=a[:n,None]*np.array([np.sqrt(1-p),np.sqrt(p)])
def t(d):return np.arange(int(d*R))/R
def tone(m):return 440*2**((m-69)/12)*2*np.pi
chords=[[50,57,62,65,69],[46,53,60,62,65],[41,48,57,60,64],[48,55,60,64,67]]
for bar in range(12):
 s=bar*2
 ch=chords[bar%4];e=[.55,.59,.65,.7,.74,.77,.78,.85,1,.94,.9,.51][bar]
 for i,m in enumerate(ch):
  x=t(3);z=tone(m)*x
  put(s,.055*e*(np.sin(z)+np.sin(z*1.004)+.27*np.sin(2*z))*np.minimum(1,x*4)*np.minimum(1,3-x),.14+i*.17)
 for j in range(8):
  a=s+j*.25
  x=t(1.7)
  if j%2==0 or bar>=4:
   z=tone(ch[[2,3,4,1,3,2,4,3][j]]+(12 if j%3==0 else 0))*x
   bell=e*.18*(np.sin(z)+.35*np.sin(z*2.002)+.2*np.sin(z*3.01))*np.exp(-x*5)*np.minimum(1,240*x)
   put(a,bell,.28+.36*(j%2));put(a+.375,bell*.28,.8);put(a+.75,bell*.13,.2)
  if j%2==0:
   x=t(.48)
   put(a,e*(1.12 if j==0 else .81)*np.sin(2*np.pi*(51*x-2.7*np.exp(-x*35)))*np.exp(-x*10))
   put(a,.28*e*np.sin(tone(ch[0]-12)*x)*np.minimum(1,20*x)*np.exp(-x*5))
  if j in (2,6) and bar>1:
   x=t(.22);put(a,e*.24*rng.normal(size=len(x))*np.exp(-x*23))
  if j%2 and bar>2:
   x=t(.11);put(a,.07*e*np.diff(rng.normal(size=len(x)+1))*np.exp(-x*55),.64)
x=t(2);put(14,.05*x*rng.normal(size=len(x)))
x=t(3);put(16,.38*np.sin(tone(38)*x)*np.exp(-1.9*x))
out[-R:]*=np.linspace(1,0,R)[:,None]
with wave.open('public/demo/Dawn.wav','wb') as f:
 f.setparams((2,2,R,0,'NONE',''))
 f.writeframes((np.tanh(out)*30900).astype('<i2').tobytes())
