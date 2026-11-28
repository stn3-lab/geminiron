"use strict";var GeminIronCockpitBundle=(()=>{var Ot=Object.defineProperty;var Pe=Object.getOwnPropertyDescriptor;var ze=Object.getOwnPropertyNames;var Ae=Object.prototype.hasOwnProperty;var Fe=(n,t)=>{for(var e in t)Ot(n,e,{get:t[e],enumerable:!0})},Ne=(n,t,e,i)=>{if(t&&typeof t=="object"||typeof t=="function")for(let r of ze(t))!Ae.call(n,r)&&r!==e&&Ot(n,r,{get:()=>t[r],enumerable:!(i=Pe(t,r))||i.enumerable});return n};var Ie=n=>Ne(Ot({},"__esModule",{value:!0}),n);var an={};Fe(an,{GeminIronCockpitElement:()=>ft,HttpCockpitAdapter:()=>ht,registerCockpitElement:()=>Ut,withWidgetEvents:()=>He});function q(n){return n.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}function Rt(n,t,e){return n+(t-n)*e}function Qt(n){return n-Math.floor(n)}function Pt(n,t){let e=Math.floor(n),i=Math.floor(t),r=n-e,s=t-i;r=r*r*(3-2*r),s=s*s*(3-2*s);let o=I(e,i),l=I(e+1,i),c=I(e,i+1),g=I(e+1,i+1);return o+(l-o)*r+(c-o)*s+(o-l-c+g)*r*s}function I(n,t){let e=Math.sin(n*12.9898+t*78.233)*43758.5453;return e-Math.floor(e)}function Ft(n,t){let e=Math.PI*(3-Math.sqrt(5)),i=1-2*(n+.5)/t,r=Math.sqrt(1-i*i),s=n*e;return[r*Math.cos(s),i,r*Math.sin(s)]}function Be(n,t){return Math.atan2(Math.sin(n-t),Math.cos(n-t))}function X(n,t,e,i,r){let s=Math.sin(t),o=Math.cos(t),l=Math.sin(n),c=Math.cos(n);return(g,m,h)=>{let d=g*c+h*l,p=-g*l+h*c,b=m*o-p*s,f=m*s+p*o;return[e+d*r,i-b*r,f]}}function Zt(n,t,e,i){if(!i){let s=Math.round((e?1-n:n)*255);return`rgba(${s},${s},${s},${t})`}let r=s=>Math.round(e?s*(1-n):s+(255-s)*n);return`rgba(${r(i.r)},${r(i.g)},${r(i.b)},${t})`}function te(n,t,e,i=.3,r){for(let s of t){let o=s.a??1,l=Math.min(1,Math.max(0,s.white));n.fillStyle=Zt(l,o,e,r),n.beginPath(),n.arc(s.x,s.y,s.r,0,Math.PI*2),n.fill()}}function ee(n,t,e,i){for(let r of t){let s=r.a??1,o=Math.min(1,Math.max(0,r.white));n.strokeStyle=Zt(o,s,e,i),n.lineWidth=r.w,n.beginPath(),n.moveTo(r.x1,r.y1),n.lineTo(r.x2,r.y2),n.stroke()}}function V(n,t,e=.3){let i=[];for(let r of n)(r.a??1)<.02||(r.r=Math.max(e,r.r),i.push(r));return i.sort((r,s)=>r.z-s.z),{dots:i,lines:t.filter(r=>(r.a??1)>=.02)}}function bt(n,t,e,i){t.lines.length&&ee(n,t.lines,e,i),te(n,t.dots,e,.3,i)}function Q(n,t){return(n/300)**t}var De=[["latRings","lonDensity"],["rings","lonDensity"],["lanes","segs"]],qe=["orbitN","ghostN","nodeN","strandN","signals"],Ge=["iconD"],Ve=["rBase","rDepth","rActive","rDot","ghostR","partR","partRDepth","nodeR","nodeRDepth"];function Je(n,t){let e={...n},i=new Set,r=Math.sqrt(t);for(let[s,o]of De){let l=e[s],c=e[o];l!=null&&c!=null&&!i.has(s)&&!i.has(o)&&(e[s]=Math.max(2,Math.round(l*r)),e[o]=Math.max(2,Math.round(c*r)),i.add(s),i.add(o))}for(let s of qe){let o=e[s];o!=null&&o!==0&&!i.has(s)&&(e[s]=Math.max(1,Math.round(o*t)))}for(let s of Ge){let o=e[s];o!=null&&(e[s]=Math.max(.02,o*t))}return e}function je(n,t){let e={...n};for(let i of Ve){let r=e[i];r!=null&&(e[i]=r*t)}return e.rSizeMul=(e.rSizeMul??1)*t,e}var Ke={globe:{latRings:17,lonDensity:44,rBase:.6,rDepth:1.7,rBoost:1,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},orbits:{orbitN:12,ghostN:40,ghostR:.9,ghostA:.5,particles:3,partR:1.2,partRDepth:1.6,rsPow:.6,rMin:.3},rubik:{latRings:15,lonDensity:40,moveCount:14,rBase:.6,rDepth:1.7,rActive:.3,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},wave:{rings:15,lonDensity:40,rBase:.6,rDepth:1.7,rsPow:.6,rMin:.3},web:{nodeN:30,thr:.72,signals:5,nodeR:1.4,nodeRDepth:1.8,lineW:.8,rsPow:.6,rMin:.3},braid:{strandN:52,turns:3,ghostN:150,rBase:1.2,rDepth:1.8,rsPow:.6,rMin:.3},ribbon:{lanes:5,segs:88,ghostN:150,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},ring:{lanes:5,segs:88,ghostN:0,faceOn:1,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},morph:{rDot:.021,iconD:1,rMin:.25}},Ue=(n,t,e)=>{let i=n/2,r=n/2,s=n/2*.76,o=X(t*.4,.3,i,r,1),l=Q(n,e.rsPow??.6),c=[],g=e.ghostN??150;for(let d=0;d<g;d++){let p=Ft(d,g),[b,f,u]=o(p[0]*s,p[1]*s,p[2]*s),k=(u/s+1)/2;c.push({x:b,y:f,z:u,r:.8*l,white:.78,a:.1+.22*k})}let m=e.strandN??52,h=e.turns??3;for(let d=0;d<3;d++){let p=d/3*2*Math.PI;for(let b=0;b<m;b++){let f=(Qt(b/m+t*.045)*2-1)*.96,u=Math.sqrt(Math.max(0,1-f*f)),k=Math.min(1,(1-Math.abs(f))/.1),w=f*Math.PI*h+p,y=1+.075*Math.sin(f*Math.PI*h*2+p*2+t*.8),S=u*s*y,[M,E,T]=o(Math.cos(w)*S,f*s*y,Math.sin(w)*S),x=(T/s+1)/2;c.push({x:M,y:E,z:T,r:((e.rBase??1.2)+(e.rDepth??1.8)*x)*l,white:.55-.45*x,a:k*(.45+.55*x)})}}return V(c,[],e.rMin)};function We(n,t,e,i){let r=2*t*e+i,s=n%r,o=new Array(t).fill(0),l=-1;if(s<2*t*e){let c=Math.floor(s/e),g=(s-c*e)/e,h=1-(1-Math.min(1,g/.7))**3;if(c<t){for(let d=0;d<c;d++)o[d]=1;o[c]=h,l=c}else{let d=2*t-1-c;for(let p=0;p<d;p++)o[p]=1;o[d]=1-h,l=d}}return{amount:o,active:l}}function Ye(n,t,e){let[i,r,s]=n,o=!1;for(let l=0;l<t.length;l++){if(e.amount[l]<=0)continue;let c=t[l],g=c.axis===0?i:c.axis===1?r:s;if(g<c.lo||g>=c.hi)continue;l===e.active&&(o=!0);let m=c.ang*e.amount[l],h=Math.cos(m),d=Math.sin(m);if(c.axis===0){let p=r*h-s*d;s=r*d+s*h,r=p}else if(c.axis===1){let p=i*h+s*d;s=-i*d+s*h,i=p}else{let p=i*h-r*d;r=i*d+r*h,i=p}}return[i,r,s,o]}function Xe(n){let t=[];for(let e=0;e<n;e++){let i=Math.min(2,Math.floor(I(e,2.3)*3)),r=-1+.5*Math.min(3,Math.floor(I(e,5.9)*4)),s=I(e,7.7)<.5?1:-1;t.push({axis:i,lo:r,hi:r+.5,ang:s*Math.PI/2})}return t}var Qe=(n,t,e)=>{let r=n/2,s=n/2,o=n/2*.82,l=.4+.06*Math.sin(t*.35),c=X(t*.5,l,r,s,o),g=t*(.5+(1.7-.5)*(e.scanMul??1)),m=Q(n,e.rsPow??.6),h=e.dimBase??1,d=[],p=e.latRings??17,b=e.lonDensity??44;for(let f=0;f<=p;f++){let u=-Math.PI/2+f/p*Math.PI,k=Math.cos(u),w=Math.sin(u),y=Math.max(1,Math.round(Math.abs(k)*b));for(let S=0;S<y;S++){let M=S/y*2*Math.PI,[E,T,x]=c(k*Math.cos(M),w,k*Math.sin(M)),_=(x+1)/2,H=Be(M+t*.5,g),O=Math.exp(-(H*H)/.18)*Math.max(0,x);d.push({x:E,y:T,z:x,r:((e.rBase??.6)+(e.rDepth??1.7)*_+(e.rBoost??1)*O)*m,white:(e.inkFar??.62)-(e.inkSpan??.54)*_,a:h+(1-h)*Math.min(1,O)})}}return V(d,[],e.rMin)},Ze=(n,t,e)=>{let i=n/2,r=n/2,s=n/2*.82,o=X(t*.55,.35+.1*Math.sin(t*.9),i,r,s),l=Q(n,e.rsPow??.6),c=e.moveCount??14,g=Xe(c),m=We(t,c,.42,1.2),h=[],d=e.latRings??15,p=e.lonDensity??40;for(let b=0;b<=d;b++){let f=-Math.PI/2+b/d*Math.PI,u=Math.cos(f),k=Math.sin(f),w=Math.max(1,Math.round(Math.abs(u)*p));for(let y=0;y<w;y++){let S=y/w*2*Math.PI,[M,E,T,x]=Ye([u*Math.cos(S),k,u*Math.sin(S)],g,m),[_,H,O]=o(M,E,T),$=(O+1)/2;h.push({x:_,y:H,z:O,r:((e.rBase??.6)+(e.rDepth??1.7)*$+(x?e.rActive??.3:0))*l,white:(e.inkFar??.62)-(e.inkSpan??.54)*$-(x?.14:0)})}}return V(h,[],e.rMin)},ti=(n,t,e)=>{let i=n/2,r=n/2,s=n/2*.874,o=X(t*.18,.38,i,r,1),l=Q(n,e.rsPow??.6),c=[],g=e.rings??15,m=e.lonDensity??40;for(let h=0;h<=g;h++){let d=-Math.PI/2+h/g*Math.PI,p=Math.cos(d),b=Math.sin(d),f=.62*Math.sin(t*2.1-h*.52)+.38*Math.sin(t*1.27+h*.83),u=s*(.88+.105*f),k=Math.max(1,Math.round(Math.abs(p)*m));for(let w=0;w<k;w++){let y=w/k*2*Math.PI,[S,M,E]=o(p*Math.cos(y)*u,b*u,p*Math.sin(y)*u),T=(E/s+1)/2,x=Math.max(0,f);c.push({x:S,y:M,z:E,r:((e.rBase??.6)+(e.rDepth??1.7)*T)*(1+.4*x)*l,white:.66-.56*T-.1*x})}}return V(c,[],e.rMin)};function ei(n){return n*n*(3-2*n)}function ie(n){let t=n.length,e=[],i=0;for(let r=0;r<t;r++){let s=n[r],o=n[(r+1)%t],l=Math.hypot(o[0]-s[0],o[1]-s[1]);e.push(l),i+=l}return r=>{let s=r*i,o=0;for(;s>e[o]&&o<t-1;)s-=e[o],o++;let l=n[o],c=n[(o+1)%t],g=e[o]?Math.min(1,s/e[o]):0;return[l[0]+(c[0]-l[0])*g,l[1]+(c[1]-l[1])*g]}}var ii=n=>{let t=-Math.PI/2+n*2*Math.PI;return[Math.cos(t)*.24,Math.sin(t)*.24]},ni=ie([[0,-.26],[.24,.16],[-.24,.16]]),ri=ie([[0,-.2],[.2,-.2],[.2,.2],[-.2,.2],[-.2,-.2]]),zt=[ii,ni,ri];function si(n){return Math.max(6,Math.round(34*n))}var At=1.4,ne=.9,mt=At+ne,oi=(n,t,e)=>{let i=zt.length,r=t%(mt*i),s=e.shape!=null&&e.shape>=0&&e.shape<i?Math.floor(e.shape):-1,o=s>=0?s:Math.floor(r/mt),l=s>=0?t%mt:r-o*mt,c=s>=0?0:l>At?ei((l-At)/ne):0,g=e.spread??1,m=zt[o],h=s>=0?m:zt[(o+1)%i],d=160,p=[];for(let T=0;T<d;T++){let x=T/d,_=m(x),H=h(x);p.push([(_[0]+(H[0]-_[0])*c)*g,(_[1]+(H[1]-_[1])*c)*g])}let b=[],f=0;for(let T=0;T<d;T++){let x=p[T],_=p[(T+1)%d],H=Math.hypot(_[0]-x[0],_[1]-x[1]);b.push(H),f+=H}let u=si(e.iconD??1),k=(e.rDot??.021)*1.35*g,w=1+.02*Math.sin(l*3.1),y=[],S=n/2,M=0,E=0;for(let T=0;T<u;T++){let x=T/u*f;for(;E+b[M]<x&&M<d-1;)E+=b[M],M++;let _=p[M],H=p[(M+1)%d],O=b[M]?Math.min(1,(x-E)/b[M]):0,$=(_[0]+(H[0]-_[0])*O)*w,N=(_[1]+(H[1]-_[1])*O)*w;y.push({x:S+$*n,y:S+N*n,z:0,r:Math.max(.35,k*n),white:.1})}return V(y,[],e.rMin)},ai=(n,t,e)=>{let i=n/2,r=n/2,s=n/2*.82,o=X(t*.12,.3,i,r,1),l=Q(n,e.rsPow??.6),c=[],g=e.orbitN??12,m=e.ghostN??40,h=e.particles??3;for(let d=0;d<g;d++){let p=I(d,1.7),b=I(d,5.2),f=I(d,8.9),u=s*(.45+.52*p),k=p*2*Math.PI,w=Math.acos(2*b-1),y=Math.sin(w)*Math.cos(k),S=Math.cos(w),M=Math.sin(w)*Math.sin(k),E=-S,T=y,x=0,_=Math.max(1e-6,Math.sqrt(E*E+T*T));E/=_,T/=_;let H=S*x-M*T,O=M*E-y*x,$=y*T-S*E,N=(.25+.55*f)*(f>.5?1:-1);for(let A=0;A<m;A++){let P=A/m*2*Math.PI,[z,W,tt]=o((E*Math.cos(P)+H*Math.sin(P))*u,(T*Math.cos(P)+O*Math.sin(P))*u,(x*Math.cos(P)+$*Math.sin(P))*u),Y=(tt/u+1)/2;c.push({x:z,y:W,z:tt,r:(e.ghostR??.9)*l,white:.72,a:(e.ghostA??.5)*(.4+.6*Y)})}for(let A=0;A<h;A++){let P=t*N+A/h*2*Math.PI+b*6,[z,W,tt]=o((E*Math.cos(P)+H*Math.sin(P))*u,(T*Math.cos(P)+O*Math.sin(P))*u,(x*Math.cos(P)+$*Math.sin(P))*u),Y=(tt/u+1)/2;c.push({x:z,y:W,z:tt,r:((e.partR??1.2)+(e.partRDepth??1.6)*Y)*l,white:.3-.22*Y})}}return V(c,[],e.rMin)},Yt=(n,t,e)=>{let i=n/2,r=n/2,s=n/2*.78,o=e.spin??1,l=.3,c=X(t*.1*o,l,i,r,1),g=Q(n,e.rsPow??.6),m=[],h=e.ghostN??150;for(let $=0;$<h;$++){let N=Ft($,h),[A,P,z]=c(N[0]*s,N[1]*s,N[2]*s),W=(z/s+1)/2;m.push({x:A,y:P,z,r:.8*g,white:.78,a:.1+.22*W})}let d=t*.24*o,p=e.faceOn?-l:.55+.3*Math.sin(t*.18)*o,b=Math.cos(d),f=0,u=Math.sin(d),k=-u*Math.sin(p),w=Math.cos(p),y=b*Math.sin(p),S=f*y-u*w,M=u*k-b*y,E=b*w-f*k,T=.23*(e.wobMul??1),x=e.faceOn?s/(1+.85*T):s,_=e.lanes??5,H=e.segs??88,O=Math.max(1,Math.round(_*(e.bandMul??1)));for(let $=0;$<O;$++){let N=($-(O-1)/2)*.075,A=Math.abs($-(O-1)/2)/Math.max(1,(O-1)/2);for(let P=0;P<H;P++){let z=P/H*2*Math.PI,W=(.16*Math.sin(z*3-t*1.7+$*.22)+.07*Math.sin(z*5+t*1.1))*(e.wobMul??1),tt=e.faceOn?1+W:1,Y=e.faceOn?N:N+W,Ct=b*Math.cos(z)+k*Math.sin(z)+S*Y,Lt=f*Math.cos(z)+w*Math.sin(z)+M*Y,Et=u*Math.cos(z)+y*Math.sin(z)+E*Y,_t=Math.sqrt(Ct*Ct+Lt*Lt+Et*Et),$t=x*tt,[Oe,Re,Wt]=c(Ct/_t*$t,Lt/_t*$t,Et/_t*$t),Ht=(Wt/s+1)/2;m.push({x:Oe,y:Re,z:Wt,r:((e.rBase??1.1)+(e.rDepth??1.7)*Ht)*(1-.25*A)*g,white:.52-.44*Ht+.18*A,a:.4+.6*Ht})}}return V(m,[],e.rMin)},li=(n,t,e)=>{let i=n/2,r=n/2,s=n/2*.8*(e.spread??1),o=X(t*.12,.32,i,r,s),l=Q(n,e.rsPow??.6),c=e.nodeN??30,g=e.thr??.72,m=e.nodeR??1.4,h=e.nodeRDepth??1.8,d=[];for(let u=0;u<c;u++){let k=Ft(u,c),w=k[0]+.3*(Pt(u*.31+9,t*.24)-.5)*2,y=k[1]+.3*(Pt(u*.53+27,t*.21)-.5)*2,S=k[2]+.3*(Pt(u*.77+55,t*.27)-.5)*2,M=Math.sqrt(w*w+y*y+S*S);d.push([w/M,y/M,S/M])}let p=[],b=[];for(let u=0;u<c;u++)for(let k=u+1;k<c;k++){let w=d[u][0]-d[k][0],y=d[u][1]-d[k][1],S=d[u][2]-d[k][2],M=Math.sqrt(w*w+y*y+S*S);if(M>=g)continue;let[E,T,x]=o(d[u][0],d[u][1],d[u][2]),[_,H,O]=o(d[k][0],d[k][1],d[k][2]),$=((x+O)/2+1)/2;p.push({x1:E,y1:T,x2:_,y2:H,white:.42,a:(1-M/g)*(.3+.55*$),w:Math.max(.6,(e.lineW??.8)*l)})}for(let u=0;u<c;u++){let[k,w,y]=o(d[u][0],d[u][1],d[u][2]),S=(y+1)/2,M=1+.25*Math.sin(t*1.4+u*2.7);b.push({x:k,y:w,z:y,r:(m+h*S)*M*l,white:.55-.45*S})}let f=e.signals??5;for(let u=0;u<f;u++){let k=Math.floor(t*.55+u*7.31),w=Math.floor(I(k,u*3.1+1.7)*c),y=Math.floor(I(k,u*5.7+4.2)*c);if(w===y)continue;let S=Qt(t*.55+u*7.31),M=Rt(d[w][0],d[y][0],S),E=Rt(d[w][1],d[y][1],S),T=Rt(d[w][2],d[y][2],S),x=Math.max(1e-6,Math.sqrt(M*M+E*E+T*T)),[_,H,O]=o(M/x,E/x,T/x),$=(O+1)/2;b.push({x:_,y:H,z:O,r:(m*1.5+h*$)*l,white:.05,a:.5+.5*$})}return V(b,p,e.rMin)},at={orbits:ai,globe:Qe,rubik:Ze,wave:ti,web:li,braid:Ue,ribbon:Yt,ring:Yt,morph:oi},ci=Object.fromEntries(Object.entries(at).map(([n,t])=>[n,(e,i,r,s,o)=>bt(e,t(i,r,o),s)])),re={working:"orbits",searching:"globe",solving:"rubik",listening:"wave",connecting:"web",weaving:"braid",composing:"ribbon",breathing:"ring",shaping:"morph"},di={orbits:{64:{speed:1.885,count:1,size:1},32:{speed:2.9072,count:.4251,size:1.6849},20:{speed:3.9,count:.238,size:2.4}},globe:{64:{speed:2.015,count:.42,size:1.15,extra:{scanMul:4.08,dimBase:.45}},32:{speed:2.3803,count:.1839,size:1.4769,extra:{scanMul:4.2301,dimBase:.45}},20:{speed:2.665,count:.105,size:1.75,extra:{scanMul:4.335,dimBase:.45}}},rubik:{64:{speed:1.82,count:.35,size:1.05},32:{speed:1.8964,count:.1537,size:1.4951},20:{speed:1.95,count:.088,size:1.9}},wave:{64:{speed:4.388,count:.341,size:1},32:{speed:4.1512,count:.169,size:1.3232},20:{speed:3.998,count:.105,size:1.6}},web:{64:{speed:3.315,count:1.35,size:.95},32:{speed:5.0104,count:.4942,size:1.2571},20:{speed:6.63,count:.25,size:1.52}},braid:{64:{speed:1.625,count:.5,size:1},32:{speed:2.2234,count:.2056,size:1.2011},20:{speed:2.75,count:.1125,size:1.36}},ribbon:{64:{speed:2.34,count:.25,size:.85,extra:{spin:0,bandMul:3.9,wobMul:1}},32:{speed:2.7776,count:.0969,size:.9766,extra:{spin:0,bandMul:4.49,wobMul:1}},20:{speed:3.12,count:.051,size:1.073,extra:{spin:0,bandMul:4.94,wobMul:1}}},ring:{64:{speed:3.24,count:.25,size:.956,extra:{spin:0,bandMul:3.627,wobMul:.368}},32:{speed:3.5517,count:.0678,size:1.31,extra:{spin:0,bandMul:3.8265,wobMul:.4751}},20:{speed:3.78,count:.028,size:1.622,extra:{spin:0,bandMul:3.968,wobMul:.565}}},morph:{64:{speed:2.405,count:.702,size:.395,extra:{spread:1.45}},32:{speed:2.2057,count:.5937,size:.6916,extra:{spread:1.45}},20:{speed:2.08,count:.53,size:1.011,extra:{spread:1.45}}}},Xt=new Map;function Nt(n,t){let e=`${n}-${t}`,i=Xt.get(e);if(i)return i;let r=re[n],s=di[r][t],o={...Ke[r]};s.count!==1&&(o=Je(o,s.count)),s.size!==1&&(o=je(o,s.size)),s.extra&&(o={...o,...s.extra});let l={mode:r,speed:s.speed,opts:o};return Xt.set(e,l),l}var de={agy:"#7C6BFF",claude:"#D97757",codex:"#10A37F"},pi={deepseek:"#4D8EFF",google:"#7C6BFF",openai:"#10A37F",anthropic:"#D97757"},se="#F59E0B",gi="#EF4444",ui=["queued","thinking","executing","verifying","slow_warn","stalled","failed","completed"],hi={queued:{library:"breathing",speed:.55},thinking:{library:"searching",speed:1},executing:{library:"working",speed:1},verifying:{library:"connecting",speed:1},slow_warn:{library:"listening",speed:.45},stalled:{library:"breathing",speed:.22},failed:{library:"solving",speed:.5},completed:{library:"shaping",speed:.65}},fi={slow_warn:se,stalled:se,failed:gi},oe=new Map;function It(n){let t=oe.get(n);if(t)return t;let e=n.replace("#",""),i=Number.parseInt(e.length===3?e.split("").map(s=>s+s).join(""):e,16),r={r:i>>16&255,g:i>>8&255,b:i&255};return oe.set(n,r),r}function mi(n,t,e){let i=fi[n];if(i)return It(i);let r=e?pi[e]:void 0;return It(r??de[t])}function bi(n){return n>=48?64:32}function ct(n){let t=n.trim().toLowerCase().replace(/[\s-]+/g,"_");return ui.includes(t)?t:t==="running"||t==="working"||t==="active"||t==="edit"?"executing":t==="queued"||t==="pending"||t==="starting"||t==="idle"?"queued":t==="done"||t==="success"||t==="succeeded"||t==="complete"?"completed":t==="error"||t==="blocked"||t==="cancelled"||t==="canceled"?"failed":t==="timeout"||t==="timed_out"||t==="freeze"?"stalled":t==="warn"||t==="warning"||t==="slow"?"slow_warn":t==="verify"||t==="checking"?"verifying":t==="think"||t==="reasoning"?"thinking":null}function dt(n){let t=n.trim().toLowerCase();return t==="agy"||t==="google"||t==="gemini"||t==="antigravity"||t==="orchestrator"?"agy":t==="claude"||t==="anthropic"?"claude":"codex"}function pe(n){let t=n.trim().toLowerCase();return t?/deepseek/.test(t)?"deepseek":/google|gemini|gemma/.test(t)?"google":/openai|gpt|^o\d/.test(t)?"openai":/anthropic|claude/.test(t)?"anthropic":"":""}function vi(n){return n.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;")}function ge(n){let t=n.size??38,e=n.provider?pe(n.provider):"",i=n.key?` data-orb-key="${vi(n.key)}"`:"",r=e?` data-orb-provider="${e}"`:"";return`<span class="orb" style="--orb-size:${t}px" aria-hidden="true"><canvas class="orb-canvas" data-orb data-orb-state="${n.state}" data-orb-vendor="${n.vendor}"${r}${i} data-orb-size="${t}"></canvas></span>`}function et(n,t){let e=!1;if(t.orbState&&n.dataset.orbState!==t.orbState&&(n.dataset.orbState=t.orbState,e=!0),t.vendor&&n.dataset.orbVendor!==t.vendor&&(n.dataset.orbVendor=t.vendor,e=!0),t.modelProvider!==void 0){let i=pe(t.modelProvider);i&&n.dataset.orbProvider!==i?(n.dataset.orbProvider=i,e=!0):!i&&n.dataset.orbProvider&&(delete n.dataset.orbProvider,e=!0)}if(e){for(let i of rt)if(i.canvas===n){i.redraw();break}pt()}}var lt=new Map;function ki(n){return n?lt.get(n)??null:null}function ae(n,t){if(n&&(lt.set(n,t),lt.size>240)){let e=lt.keys().next().value;typeof e=="string"&&e!==n&&lt.delete(e)}}var Bt=class{canvas;ctx;key;state;vendor;provider="";mode=at.orbits;opts={};speed=1;tint=It(de.codex);size=38;dpr=0;time=0;constructor(t,e,i){this.canvas=t,this.ctx=e,this.key=t.dataset.orbKey??"",this.state=ct(t.dataset.orbState??"")??"queued",this.vendor=dt(t.dataset.orbVendor??"codex"),this.provider=t.dataset.orbProvider??"",this.time=ki(this.key)??(i?.6:0),this.resolve()}resolve(){let t=hi[this.state],e=Nt(t.library,bi(Number(this.canvas.dataset.orbSize??38)));this.mode=at[e.mode],this.opts=e.opts,this.speed=e.speed*t.speed,this.tint=mi(this.state,this.vendor,this.provider)}readState(){let t=ct(this.canvas.dataset.orbState??""),e=dt(this.canvas.dataset.orbVendor??this.vendor),i=this.canvas.dataset.orbProvider??"";t===this.state&&e===this.vendor&&i===this.provider||(this.state=t??this.state,this.vendor=e,this.provider=i,this.resolve())}measure(){let t=this.canvas.getBoundingClientRect(),e=Number(this.canvas.dataset.orbSize??38),i=Math.max(16,Math.min(120,Math.round(t.width||e))),r=Math.min(3,Math.max(1,window.devicePixelRatio||1));i===this.size&&r===this.dpr||(this.size=i,this.dpr=r,this.canvas.width=Math.round(i*r),this.canvas.height=Math.round(i*r))}draw(){let t=this.ctx;t.setTransform(this.dpr,0,0,this.dpr,0,0),t.clearRect(0,0,this.size,this.size);let e=this.mode(this.size,this.time,this.opts);bt(t,e,!0,this.tint)}prime(){this.measure(),this.draw(),ae(this.key,this.time)}step(t){this.readState(),this.measure(),this.time+=t*this.speed,this.draw(),ae(this.key,this.time)}redraw(){this.readState(),this.measure(),this.draw()}},rt=new Set,le=new WeakSet,J=0,nt=0,ce=!1,vt=typeof window.matchMedia=="function"?window.matchMedia("(prefers-reduced-motion: reduce)"):null;function pt(){J!==0||document.hidden||vt?.matches||(J=window.requestAnimationFrame(xi))}function xi(n){J=0;let t=nt===0?1/60:Math.min(.05,(n-nt)/1e3);nt=n;let e=!1;for(let i of rt){if(!i.canvas.isConnected){rt.delete(i);continue}e=!0,i.step(t)}e&&pt()}function yi(){ce||typeof window>"u"||(ce=!0,window.addEventListener("resize",()=>{for(let n of rt)n.redraw()}),document.addEventListener("visibilitychange",()=>{document.hidden?(J!==0&&window.cancelAnimationFrame(J),J=0,nt=0):(nt=0,pt())}),vt?.addEventListener("change",()=>{if(vt.matches){J!==0&&window.cancelAnimationFrame(J),J=0;for(let n of rt)n.redraw()}else nt=0,pt()}))}function gt(n){yi();let t=n.querySelectorAll("canvas[data-orb]");for(let e of t){if(le.has(e))continue;let i=e.getContext("2d");if(!i)continue;le.add(e);let r=new Bt(e,i,vt?.matches??!1);rt.add(r),r.prime()}pt()}var ue={system:"var(--gi-accent)",tools:"var(--gi-sky)",mcp:"var(--gi-emerald)",rules:"var(--gi-terracotta)",history:"#93a4c4"};function F(n){return Number.isFinite(n)?Math.abs(n)>=1e6?`${(n/1e6).toFixed(2).replace(/\.0+$/,"")}M`:Math.abs(n)>=1e3?`${(n/1e3).toFixed(1).replace(/\.0+$/,"")}k`:String(Math.max(0,Math.round(n))):"\u2014"}function he(n){return n===null||!Number.isFinite(n)?"\u2014":n===0?"$0":n<.01?`$${n.toFixed(4)}`:n<1?`$${n.toFixed(3)}`:`$${n.toFixed(2)}`}function fe(n){let t=Math.max(0,Math.round(n));if(t<=0)return"\u23F1 \u7F13\u5B58\u5DF2\u8FC7\u671F";let e=Math.floor(t/60),i=t%60;return`\u23F1 \u7F13\u5B58\u5269 ${e}m${String(i).padStart(2,"0")}s`}function wi(n,t){let e=t.gapSec===null?"":` \xB7 \u8DDD\u79BB\u4E0A\u8F6E ${Math.round(t.gapSec)}s`,i=t.cold?" \xB7 \u975E\u9884\u671F\u51B7\u542F\u52A8":t.expected?" \xB7 \u9884\u671F\u51B7\u542F\u52A8":"";return`\u7B2C ${n+1} \u8F6E \xB7 \u547D\u4E2D ${Math.round(t.hit)}%${e}${t.newTokens>0?` \xB7 +${F(t.newTokens)} \u65B0\u8F93\u5165`:""}${i}`}var kt=class{adapter;notify;onOpenUsage;tooltip;meter;spark;ledger;callout;footer;lastState=null;usageWindow="5h";meterSignature="";sparkSignature="";ledgerSignature="";footerSignature="";calloutSignature="";ttlBase=0;ttlAnchor=0;ttlTimer;disposed=!1;constructor(t,e={}){this.adapter=e.adapter,this.notify=e.notify,this.onOpenUsage=e.onOpenUsage,t.classList.add("gi-ledger"),e.compact&&t.classList.add("is-compact"),t.innerHTML=`
      <div class="gi-ctx-meter" data-ctx-meter></div>
      <div class="gi-spark" data-spark></div>
      <div class="gi-savings" data-ledger></div>
      <div class="gi-callout" data-callout hidden></div>
      <div class="gi-usage-foot" data-usage-foot></div>
      <div class="gi-tip" data-tip hidden></div>`,this.meter=t.querySelector("[data-ctx-meter]"),this.spark=t.querySelector("[data-spark]"),this.ledger=t.querySelector("[data-ledger]"),this.callout=t.querySelector("[data-callout]"),this.footer=t.querySelector("[data-usage-foot]"),this.tooltip=t.querySelector("[data-tip]"),t.addEventListener("click",i=>{this.onClick(i)}),t.addEventListener("mouseover",i=>this.onHover(i)),t.addEventListener("mouseout",i=>this.onLeave(i))}dispose(){this.disposed=!0,this.ttlTimer!==void 0&&window.clearInterval(this.ttlTimer),this.ttlTimer=void 0}update(t){this.disposed||(this.lastState=t,this.renderMeter(t.context),this.renderSpark(t.context),this.renderLedger(t.context,t.ledger),this.renderCallout(t.context,t.ledger),this.renderFooter(t),this.syncTtlTimer(t.context))}syncTtlTimer(t){t.ttlRisk?(this.ttlBase=Math.max(0,t.ttlLeftSec),this.ttlAnchor=Date.now(),this.ttlTimer===void 0&&(this.ttlTimer=window.setInterval(()=>this.tickTtl(),1e3)),this.tickTtl()):(this.ttlTimer!==void 0&&window.clearInterval(this.ttlTimer),this.ttlTimer=void 0)}tickTtl(){if(this.disposed)return;let t=this.meter.querySelector("[data-ttl-live]");if(!t)return;let e=Math.floor((Date.now()-this.ttlAnchor)/1e3),i=Math.max(0,this.ttlBase-e),r=fe(i);t.textContent!==r&&(t.textContent=r),t.classList.toggle("is-dead",i<=0)}renderMeter(t){let e=[t.tokens,t.windowLimit,t.usedPct,t.warnLine,t.reservePct,t.cacheHit,t.segments.map(f=>`${f.key}:${f.pct}`).join(","),t.ttlRisk,t.idleSec].join("|");if(e===this.meterSignature)return;this.meterSignature=e;let i=t.tokens,r=t.windowLimit,s=t.warnLine-i,o=t.segments,l=o.reduce((f,u)=>f+u.pct,0),c=o.find(f=>f.key==="history"),g=Math.max(0,95-l);c&&g>.5&&(c.pct+=g);let m=o.map(f=>`<span class="gi-ctx-seg" style="width:${Math.max(1,f.pct).toFixed(2)}%;background:${ue[f.key]??"var(--gi-ink-faint)"}" data-tip="${q(`${f.label} \xB7 ${F(f.tokens)} tokens \xB7 ${f.pct.toFixed(1)}%`)}"></span>`).join(""),h=o.map(f=>`<span><i style="background:${ue[f.key]??"var(--gi-ink-faint)"}"></i>${q(f.label)} ${Math.round(f.pct)}%</span>`).join(""),d=`<span class="gi-ctx-seg is-reserve" style="width:${t.reservePct}%" data-tip="${q(`\u81EA\u52A8\u538B\u7F29\u4FDD\u7559\u533A \xB7 ${t.reservePct}% \xB7 \u7EA6 ${F(r*t.reservePct/100)} tokens`)}"></span>`,p=t.cacheHit===null?"":t.cacheHit<60?"bad":t.cacheHit<80?"warn":"",b=t.ttlRisk?`<span class="gi-ttl-live${t.ttlLeftSec<=0?" is-dead":""}" data-ttl-live>${fe(t.ttlLeftSec)}</span>`:"";this.meter.innerHTML=`
      <div class="gi-ctx-head">
        <strong>\u4E3B\u4F1A\u8BDD\u4E0A\u4E0B\u6587 ${F(i)} / ${F(r)}</strong>
        <span class="mono">${Math.round(t.usedPct)}%</span>
      </div>
      <div class="gi-ctx-stack">${m}${d}</div>
      <div class="gi-ctx-legend">${h}<span><i class="is-reserve"></i>\u538B\u7F29\u9884\u7559 ${t.reservePct}%</span></div>
      <div class="gi-ctx-sub">
        <span class="${s<=0?"bad":""}">${s>0?`\u8DDD ${F(t.warnLine)} \u9884\u8B66\u7EBF\u5269 ${F(s)}`:`\u5DF2\u8D8A\u8FC7 ${F(t.warnLine)} \u9884\u8B66\u7EBF ${F(-s)}`}</span>
        <span>\u81EA\u52A8\u538B\u7F29\u9884\u7559 ${t.reservePct}%</span>
        <span class="${p}">\u7F13\u5B58 ${t.cacheHit===null?"\u2014":`${Math.round(t.cacheHit)}%`}</span>
        ${b}
      </div>`}renderSpark(t){let e=t.turns.slice(-12),i=[e.map(c=>`${c.hit}:${c.cold?1:0}:${c.expected?1:0}`).join(","),t.compactAt,t.turnSource].join("|");if(i===this.sparkSignature)return;if(this.sparkSignature=i,e.length===0){this.spark.innerHTML=`
        <div class="gi-spark-head"><strong>\u6700\u8FD1 12 \u8F6E\u7F13\u5B58\u5FC3\u8DF3</strong><span>\u6682\u65E0\u9010\u8F6E\u6570\u636E</span></div>
        <div class="gi-spark-empty">\u4EA7\u751F\u4E00\u8F6E\u5BF9\u8BDD\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u6BCF\u6B21\u8BF7\u6C42\u7684\u7F13\u5B58\u547D\u4E2D\u8D8B\u52BF\u3002</div>`;return}let r=e[e.length-1],s=r.hit<60?"var(--gi-crimson)":r.hit<80?"var(--gi-amber)":"var(--gi-emerald)",o=e.map((c,g)=>{let m=c.cold?"bad":c.expected||c.hit<80?"mid":"hi",h=Math.max(5,Math.round(c.hit/100*29));return`<i class="gi-spark-bar is-${m}" style="height:${h}px" data-tip="${q(wi(g,c))}"></i>`}).join(""),l=t.compactAt!==null&&t.compactAt>=0?`<span class="gi-spark-divider" style="left:${(t.compactAt/e.length*100).toFixed(1)}%" data-tip="\u4E0A\u6B21 /compact \u68C0\u67E5\u70B9"></span>`:"";this.spark.innerHTML=`
      <div class="gi-spark-head">
        <strong>\u6700\u8FD1 12 \u8F6E\u7F13\u5B58\u5FC3\u8DF3</strong>
        <span>\u6700\u65B0\u547D\u4E2D <span class="mono" style="color:${s}">${Math.round(r.hit)}%</span>${r.cold?" \xB7 \u610F\u5916\u6389\u7F13\u5B58":""}${t.turnSource==="executors"?" \xB7 \u6267\u884C\u5668\u805A\u5408":""}</span>
      </div>
      <div class="gi-spark-wrap"><div class="gi-spark-bars">${o}</div>${l}</div>
      <div class="gi-spark-legend">
        <span><i style="background:var(--gi-emerald)"></i>\u226580% \u9AD8\u547D\u4E2D</span>
        <span><i style="background:var(--gi-amber)"></i>\u9884\u671F\u51B7\u542F\u52A8</span>
        <span><i style="background:var(--gi-crimson)"></i>\u610F\u5916\u6389\u7F13\u5B58</span>
        <span><i class="is-divider"></i>\u2506 /compact</span>
      </div>`}renderLedger(t,e){let i=[e.brainTokens,e.brainTurns,e.localTokens,e.localTurns,e.localCost,t.tokens].join("|");if(i===this.ledgerSignature)return;this.ledgerSignature=i;let r=e.brainTokens??(t.hasData?t.tokens:null),s=e.brainTurns??(t.idleSec===null&&t.turns.length?t.turns.length:null);this.ledger.innerHTML=`
      <div class="gi-ledger-card">
        <div class="gi-ledger-label"><span>Antigravity \u5927\u8111</span><span class="mono">${s===null?"\u2014":`${s} \u8F6E`}</span></div>
        <div class="gi-ledger-value">${r===null?"\u2014":F(r)}</div>
        <div class="gi-ledger-sub">\u4EC5\u627F\u62C5\u51B3\u7B56\u3001\u62C6\u5206\u4E0E\u9A8C\u6536</div>
      </div>
      <div class="gi-ledger-card">
        <div class="gi-ledger-label"><span>\u672C\u5730\u6267\u884C\u5668 Codex / Claude</span><span class="mono">${e.localTurns} \u8F6E</span></div>
        <div class="gi-ledger-value">${F(e.localTokens)}</div>
        <div class="gi-ledger-sub">${e.localCost===null?"\u96F6\u4E3B\u4F1A\u8BDD\u81A8\u80C0":`\u4F30\u7B97 ${he(e.localCost)} \xB7 \u96F6\u4E3B\u4F1A\u8BDD\u81A8\u80C0`}</div>
      </div>`}renderCallout(t,e){let i=t.tokens>=t.warnLine||t.ttlRisk,r=`${i}|${e.savedNote}|${t.tokens}|${t.ttlRisk}`;if(r===this.calloutSignature)return;this.calloutSignature=r,this.callout.hidden=!1,this.callout.className=`gi-callout${i?" is-warn":""}`;let s=i?`\u4E3B\u4F1A\u8BDD ${F(t.tokens)}${t.ttlRisk?" \u4E14\u7F13\u5B58\u5373\u5C06\u8FC7\u671F":" \u5DF2\u8D8A\u9884\u8B66\u7EBF"}\uFF0C\u5EFA\u8BAE\u5148\u7626\u8EAB\u6216\u6536\u53E3\u4EA4\u63A5\u3002`:e.savedNote;this.callout.innerHTML=`<span>${q(s)}</span>${i?`<span class="gi-callout-actions">
             <button class="gi-btn" type="button" data-act="compact">\u4E00\u952E /compact</button>
             <button class="gi-btn" type="button" data-act="handoff">\u751F\u6210\u6536\u53E3\u4EA4\u63A5\u5E76\u5F00\u65B0\u4F1A\u8BDD</button>
           </span>`:""}`}renderFooter(t){let e=this.usageWindow==="reset"?t.usage.sinceReset:t.usage.fiveHour,i=[this.usageWindow,e.tokens,e.cost].join("|");i!==this.footerSignature&&(this.footerSignature=i,this.footer.innerHTML=`
      <div class="gi-seg-mini" role="group" aria-label="\u7528\u91CF\u7A97\u53E3">
        <button type="button" data-uw="5h"${this.usageWindow==="5h"?' class="is-active"':""}>5h</button>
        <button type="button" data-uw="reset"${this.usageWindow==="reset"?' class="is-active"':""}>\u81EA\u91CD\u7F6E</button>
      </div>
      <span class="gi-usage-num mono">${F(e.tokens)} tok \xB7 ${he(e.cost)}</span>
      <button class="gi-link" type="button" data-act="open-usage">\u67E5\u770B\u5B8C\u6574\u5386\u53F2 \u2197</button>`)}async onClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-uw]");if(i?.dataset.uw){this.usageWindow=i.dataset.uw==="reset"?"reset":"5h",this.footerSignature="",this.lastState&&this.renderFooter(this.lastState);return}let r=e.closest("[data-act]");if(!r?.dataset.act)return;t.preventDefault();let s=r.dataset.act;if(s==="open-usage"){this.onOpenUsage?.();return}if(s==="compact"){await this.prefill("/compact \u8BF7\u538B\u7F29\u5F53\u524D\u4F1A\u8BDD\u4E0A\u4E0B\u6587\uFF1A\u4FDD\u7559\u5173\u952E\u51B3\u7B56\u3001\u5C1A\u672A\u4EA4\u4ED8\u7684\u4EFB\u52A1\u6E05\u5355\u4E0E\u95E8\u7981\u7ED3\u679C\uFF0C\u5176\u4F59\u7EC6\u8282\u4E22\u5F03\u3002");return}s==="handoff"&&await this.prefill("\u5F53\u524D\u4E3B\u4F1A\u8BDD\u4E0A\u4E0B\u6587\u5DF2\u504F\u91CD\uFF0C\u8BF7\u8F93\u51FA\u4E00\u4EFD\u7CBE\u7B80\u4EA4\u63A5\u6458\u8981\uFF08\u5DF2\u5B8C\u6210\u4E8B\u9879\u3001\u672A\u4EA4\u4ED8\u4EFB\u52A1\u3001\u95E8\u7981\u7ED3\u679C\u4E0E\u4E0B\u4E00\u6B65\u5EFA\u8BAE\uFF09\uFF0C\u65B9\u4FBF\u6211\u5F00\u542F\u65B0\u4F1A\u8BDD\u7EE7\u7EED\u3002")}async prefill(t){if(!this.adapter?.prefillOrSendPrompt){this.notify?.("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u81EA\u52A8\u9884\u586B\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u5EFA\u8BAE\u6307\u4EE4\u3002");return}try{await this.adapter.prefillOrSendPrompt(t),this.notify?.("\u5DF2\u9884\u586B\u6307\u4EE4\u5E76\u805A\u7126\u8F93\u5165\u6846 \xB7 \u6309 \u21B5 \u53D1\u9001\uFF08\u672A\u81EA\u52A8\u53D1\u9001\uFF09")}catch{this.notify?.("\u9884\u586B\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u8F93\u5165\u6307\u4EE4\u3002")}}onHover(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-tip]");if(!i?.dataset.tip)return;let r=i.dataset.tip;this.tooltip.textContent=r,this.tooltip.hidden=!1;let s=i.getBoundingClientRect(),o=this.tooltip.offsetWidth,l=this.tooltip.offsetHeight,c=s.left+s.width/2-o/2;c=Math.max(8,Math.min(window.innerWidth-o-8,c));let g=s.top-l-8;g<8&&(g=s.bottom+8),this.tooltip.style.left=`${c}px`,this.tooltip.style.top=`${g}px`}onLeave(t){let e=t.target;if(!(e instanceof HTMLElement)||!e.closest("[data-tip]"))return;let r=t.relatedTarget;r instanceof HTMLElement&&r.closest("[data-tip]")||(this.tooltip.hidden=!0)}};var me=32,Mi=[.16,.5,.84],be=22;function B(n){return q(n)}function ve(n){return n==="fail"?"fail":n==="warn"?"warn":n==="pass"?"pass":n==="queued"?"queued":n==="verify"?"verify":"run"}var xt=class{root;adapter;onOpenFull;canvasEl;svg;idleEl;idleCanvas;card;cardTitle;cardPill;cardSub;cardGates;cardFiles;cardNote;cardLog;cardActions;nodeRefs=new Map;state=null;selected=null;logOpen=null;summaryOpen=null;confirmKey=null;confirmTimer;cardSignature="";filesSignature="";actionsSignature="";gatesSignature="";resizeObserver=null;frame=0;disposed=!1;constructor(t,e={}){this.root=t,this.adapter=e.adapter,this.onOpenFull=e.onOpenFull,t.classList.add("gi-topo"),e.compact&&t.classList.add("is-compact"),t.innerHTML=`
      <div class="gi-topo-canvas" data-topo-canvas tabindex="0" role="group" aria-label="\u8C03\u5EA6\u62D3\u6251">
        <svg class="gi-topo-svg" aria-hidden="true"></svg>
        <div class="gi-topo-idle" data-topo-idle hidden>
          <span class="gi-orb-node is-static is-quiet">
            <span class="orb" style="--orb-size:44px" aria-hidden="true">
              <canvas class="orb-canvas" data-orb data-idle-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-key="topo:idle" data-orb-size="44"></canvas>
            </span>
            <span class="gi-orb-name">AGY \u5927\u8111</span>
            <span class="gi-orb-cap is-cap">\u968F\u65F6\u5F85\u547D \xB7 \u63D0\u51FA\u9700\u6C42\u540E\u81EA\u52A8\u62C6\u89E3\u5E76\u6D3E\u53D1\u6267\u884C\u5668</span>
          </span>
        </div>
      </div>
      <div class="gi-topo-card" data-topo-card hidden>
        <div class="gi-node-card-head">
          <span class="gi-node-card-title" data-card-title></span>
          <span class="gi-pill" data-card-pill></span>
          <span class="gi-node-card-sub mono" data-card-sub></span>
          <button class="gi-node-card-close" type="button" data-act="close-card" aria-label="\u6536\u8D77\u8282\u70B9\u5361">\xD7</button>
        </div>
        <div class="gi-node-gate-line" data-card-gates></div>
        <div class="gi-node-files" data-card-files></div>
        <div class="gi-node-note" data-card-note></div>
        <pre class="gi-log-tail mono" data-card-log hidden></pre>
        <div class="gi-node-actions" data-card-actions></div>
      </div>
      ${e.showFooter===!1?"":`<div class="gi-topo-foot">
        <span data-topo-progress></span>
        <button class="gi-btn quiet" type="button" data-act="open-full">\u5728 Agent Flow \u5C55\u5F00\u5168\u56FE \u2197</button>
      </div>`}`,this.canvasEl=t.querySelector("[data-topo-canvas]"),this.svg=t.querySelector(".gi-topo-svg"),this.idleEl=t.querySelector("[data-topo-idle]"),this.idleCanvas=t.querySelector("[data-idle-orb]"),this.card=t.querySelector("[data-topo-card]"),this.cardTitle=t.querySelector("[data-card-title]"),this.cardPill=t.querySelector("[data-card-pill]"),this.cardSub=t.querySelector("[data-card-sub]"),this.cardGates=t.querySelector("[data-card-gates]"),this.cardFiles=t.querySelector("[data-card-files]"),this.cardNote=t.querySelector("[data-card-note]"),this.cardLog=t.querySelector("[data-card-log]"),this.cardActions=t.querySelector("[data-card-actions]"),this.canvasEl.addEventListener("click",i=>this.onCanvasClick(i)),this.card.addEventListener("click",i=>{this.onCardClick(i)}),this.root.addEventListener("click",i=>{let r=i.target;r instanceof HTMLElement&&r.closest('[data-act="open-full"]')&&this.onOpenFull?.()}),this.canvasEl.addEventListener("keydown",i=>this.handleKey(i)),this.mountIdle(),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.relayout()),this.resizeObserver.observe(this.canvasEl)),window.addEventListener("resize",this.onWindowResize)}onWindowResize=()=>{this.relayout()};relayout(){if(this.disposed)return;let t=this.state?.nodes??[];this.canvasEl.classList.toggle("is-narrow",this.canvasEl.clientWidth<380),this.layoutNodes(t),this.scheduleEdges()}mountIdle(){gt(this.idleEl),et(this.idleCanvas,{orbState:"queued",vendor:"agy"})}dispose(){this.disposed=!0,this.confirmTimer!==void 0&&window.clearTimeout(this.confirmTimer),this.frame!==0&&window.cancelAnimationFrame(this.frame),this.resizeObserver?.disconnect(),this.resizeObserver=null,window.removeEventListener("resize",this.onWindowResize)}update(t){if(this.disposed)return;this.state=t;let e=t.nodes,i=new Set(e.map(s=>s.id));this.selected&&!i.has(this.selected)&&(this.selected=null),this.logOpen&&!this.selected&&(this.logOpen=null);let r=e.length===0||e.length===1&&e[0]?.id==="brain";if(this.canvasEl.classList.toggle("is-idle",r),this.canvasEl.classList.toggle("is-narrow",this.canvasEl.clientWidth<380),r){this.idleEl.hidden=!1;let s=e[0];et(this.idleCanvas,{orbState:s?.orbState??"queued",vendor:s?.vendor??"agy"})}else this.idleEl.hidden=!0;this.syncNodes(e),this.layoutNodes(e),this.scheduleEdges(),this.syncCard(),this.syncProgress(t)}syncNodes(t){let e=new Set;for(let i of t){e.add(i.id);let r=[i.tone,i.orbState,i.vendor,i.pill,i.title,i.subtitle,this.selected===i.id?"1":"0"].join("|"),s=this.nodeRefs.get(i.id);if(!s){let o=document.createElement("button");o.type="button",o.className="gi-orb-node",o.dataset.orbNode=i.id,o.style.setProperty("--orb-size",`${me}px`),o.setAttribute("aria-label",`${i.title} \xB7 ${i.pill}`),o.innerHTML=`${ge({state:i.orbState,vendor:i.vendor,size:me,key:`topo:${i.id}`})}<span class="gi-orb-name"></span><span class="gi-orb-cap"></span>`,this.canvasEl.appendChild(o);let l=o.querySelector("canvas[data-orb]"),c=o.querySelector(".gi-orb-name"),g=o.querySelector(".gi-orb-cap");s={button:o,canvas:l,name:c,cap:g,signature:""},this.nodeRefs.set(i.id,s),gt(o)}s.signature!==r&&(s.signature=r,et(s.canvas,{orbState:i.orbState,vendor:i.vendor,modelProvider:""}),s.name.textContent=i.title,s.cap.textContent=i.id==="brain"||i.id==="review"?i.subtitle:i.pill,s.cap.className=`gi-orb-cap is-${i.id==="brain"||i.id==="review"?"cap":ve(i.tone)}`,s.button.classList.toggle("is-selected",this.selected===i.id),s.button.classList.toggle("is-quiet",i.tone==="queued"),s.button.dataset.tone=i.tone,s.button.setAttribute("aria-label",`${i.title} \xB7 ${i.pill}`))}for(let[i,r]of this.nodeRefs)e.has(i)||(r.button.remove(),this.nodeRefs.delete(i))}layoutNodes(t){let e=t.length>1?208:216;if(t.length===0||t.length===1&&t[0]?.id==="brain")return;let r=new Map;for(let s of t){let o=r.get(s.col)??[];o.push(s),r.set(s.col,o)}for(let[s,o]of r){let l=Mi[Math.min(2,Math.max(0,s))]??.5;o.forEach((c,g)=>{let m=this.nodeRefs.get(c.id);if(!m)return;let h=o.length===1?.46:.25+g*(.47/(o.length-1));m.button.style.left=`${(l*100).toFixed(2)}%`,m.button.style.top=`${(e*h).toFixed(1)}px`,m.button.dataset.col=String(s),m.button.dataset.row=String(g)})}}scheduleEdges(){this.disposed||this.frame!==0||(this.frame=window.requestAnimationFrame(()=>{this.frame=0,this.drawEdges()}))}drawEdges(){let t=this.state;if(!t)return;let e=this.canvasEl.getBoundingClientRect();if(!e.width||!e.height)return;let i=Math.round(e.width),r=Math.round(e.height);this.svg.setAttribute("width",String(i)),this.svg.setAttribute("height",String(r)),this.svg.setAttribute("viewBox",`0 0 ${i} ${r}`);let s=new Map;for(let[l,c]of this.nodeRefs){let g=c.canvas.getBoundingClientRect();s.set(l,{x:g.left-e.left+g.width/2,y:g.top-e.top+g.height/2})}let o=[];for(let l of t.edges){let c=s.get(l.from),g=s.get(l.to);if(!c||!g)continue;let m=c.x+be,h=g.x-be;if(h<=m)continue;let d=(m+h)/2,p=`M${m.toFixed(1)},${c.y.toFixed(1)} C${d.toFixed(1)},${c.y.toFixed(1)} ${d.toFixed(1)},${g.y.toFixed(1)} ${h.toFixed(1)},${g.y.toFixed(1)}`;o.push(`<path class="gi-edge is-${l.tone}" d="${p}"></path>`),(l.tone==="run"||l.tone==="verify")&&o.push(`<path class="gi-edge-flow" pathLength="100" d="${p}"></path>`)}this.svg.innerHTML=o.join("")}nodeById(t){return!t||!this.state?null:this.state.nodes.find(e=>e.id===t)??null}revealCardOnSelect=!1;onCanvasClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-orb-node]");if(!i)return;t.preventDefault(),t.stopPropagation();let r=i.dataset.orbNode??"";this.selected=this.selected===r?null:r,this.logOpen=null,this.summaryOpen=null,this.cardSignature="",this.armCancel(null),this.syncNodes(this.state?.nodes??[]),this.syncCard(),this.revealCardOnSelect=this.selected!==null}syncCard(){let t=this.nodeById(this.selected);if(this.card.hidden=t===null,!t){this.cardSignature="";return}let e=!!t.jobId,i=t.gates.map(c=>`${c.key}:${c.status}`).join(",")+`${t.review?.status??""}${t.tone}`;i!==this.gatesSignature&&(this.gatesSignature=i,this.cardGates.innerHTML=this.gatesHtml(t));let r=t.files.map(c=>`${c.path}:${c.additions}:${c.deletions}:${c.outside}`).join("|");r!==this.filesSignature&&(this.filesSignature=r,this.cardFiles.innerHTML=t.files.length?this.filesHtml(t):"");let s=[t.id,t.tone,t.status,this.logOpen===t.jobId,this.summaryOpen===t.jobId,this.confirmKey??""].join("|");s!==this.actionsSignature&&(this.actionsSignature=s,this.cardActions.innerHTML=this.actionsHtml(t,e));let o=[t.id,t.title,t.pill,t.tone,t.jobId,t.activity].join("|");o!==this.cardSignature&&(this.cardSignature=o,this.cardTitle.textContent=t.title,this.cardPill.textContent=t.pill,this.cardPill.className=`gi-pill is-${ve(t.tone)}`,this.cardSub.textContent=t.jobId,this.cardSub.hidden=!t.jobId,this.cardNote.textContent=t.activity||t.note,this.cardNote.className=`gi-node-note${t.tone==="fail"?" is-fail":t.tone==="warn"?" is-warn":t.tone==="pass"?" is-pass":""}`),this.revealCardOnSelect&&(this.revealCardOnSelect=!1,this.card.scrollIntoView({block:"nearest"}));let l=e&&this.logOpen===t.jobId;if(this.cardLog.hidden=!l,l){let c=t.logTail.slice(-8).join(`
`)||"\uFF08\u6682\u65E0\u65E5\u5FD7\u8F93\u51FA\uFF09";if(this.cardLog.textContent!==c){let g=this.cardLog.scrollTop;this.cardLog.textContent=c,this.cardLog.scrollTop=g}}}gatesHtml(t){if(t.gates.length===0)return t.review?`<span class="gi-review is-${t.review.status}">${B(t.review.summary||"\u8DE8\u5F15\u64CE\u5BA1\u67E5")}</span>`:"";let e={pass:"\u2713",fail:"\u2715",warn:"!",pending:"\u2026",missing:"\u2013"},i=t.gates.map(s=>`<span class="gi-gate-pill is-${s.status}">${e[s.status]??"\u2013"} ${B(s.label)}</span>`).join(""),r="";if(t.review){let s=t.review.status==="approved"?`${t.review.implementer} \u5B9E\u65BD \xB7 ${t.review.reviewer} \u8DE8\u5BA1\u901A\u8FC7`:t.review.status==="rejected"?`${t.review.implementer} \u5B9E\u65BD \xB7 ${t.review.reviewer} \u8DE8\u5BA1\u6253\u56DE`:`${t.review.implementer} \u5B9E\u65BD \xB7 \u5F85 ${t.review.reviewer} \u8DE8\u5BA1`;r=`<span class="gi-review is-${t.review.status}">${B(s)}</span>`}return i+r}filesHtml(t){return t.files.map(e=>`<button class="gi-file-chip${e.outside?" is-outside":""}" type="button" data-file="${B(e.path)}" title="\u5728\u53F3\u4FA7\u6253\u5F00 ${B(e.path)} \u7684 Diff"><span class="gi-fpath">${B(e.path)}</span><span class="gi-add">+${e.additions}</span><span class="gi-del">-${e.deletions}</span>${e.outside?"<span>!</span>":""}</button>`).join("")}actionsHtml(t,e){if(!e)return`<span class="gi-track-tag is-brain">\u5927\u8111\u51B3\u7B56</span>
        <button class="gi-btn" type="button" data-act="takeover" data-job="${B(t.jobId)}">\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D</button>`;let i=t.tone==="run"||t.tone==="verify"||t.tone==="warn"||t.tone==="fail",r=this.confirmKey===`cancel:${t.jobId}`,s=[];return i?(s.push('<span class="gi-track-tag is-zero">0 Token \u76F4\u8FDE</span>'),s.push(`<button class="gi-btn" type="button" data-act="log" data-job="${B(t.jobId)}">${this.logOpen===t.jobId?"\u6536\u8D77\u65E5\u5FD7\u5C3E":"\u67E5\u770B\u65E5\u5FD7\u5C3E"}</button>`),t.tone!=="run"&&t.tone!=="verify"&&(s.push('<span class="gi-track-tag is-brain">\u5927\u8111\u9884\u586B</span>'),s.push(`<button class="gi-btn" type="button" data-act="takeover" data-job="${B(t.jobId)}">\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D</button>`)),s.push(`<button class="gi-btn${r?" is-armed":""}" type="button" data-act="cancel" data-job="${B(t.jobId)}">${r?"\u786E\u8BA4\u4E2D\u6B62?":"\u4E2D\u6B62"}</button>`),t.tone!=="run"&&t.tone!=="verify"&&s.push('<span class="gi-node-hint">\u4E2D\u6B62\u9700 1.5s \u5185\u4E8C\u6B21\u70B9\u51FB\u786E\u8BA4</span>')):(s.push('<span class="gi-track-tag is-zero">0 Token \u76F4\u8FDE</span>'),s.push(`<button class="gi-btn" type="button" data-act="summary" data-job="${B(t.jobId)}">${this.summaryOpen===t.jobId?"\u6536\u8D77\u4EA7\u51FA\u7B80\u62A5":"\u4EA7\u51FA\u7B80\u62A5"}</button>`),s.push('<span class="gi-node-hint">\u70B9\u51FB\u6587\u4EF6\u82AF\u7247\u6253\u5F00 Diff</span>')),this.summaryOpen===t.jobId&&s.push(`<div class="gi-node-note is-pass">${B(t.summary||t.activity||"\u8BE5\u8282\u70B9\u5DF2\u5B8C\u6210\u5168\u90E8\u9A8C\u6536\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002")}</div>`),s.join("")}async onCardClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-file]");if(i?.dataset.file){t.preventDefault();let c=i.dataset.file;if(this.adapter?.openFileDiff)try{await this.adapter.openFileDiff(c)}catch{}return}let r=e.closest("[data-act]");if(!r?.dataset.act)return;t.preventDefault(),t.stopPropagation();let s=r.dataset.act,o=r.dataset.job??"",l=this.nodeById(this.selected);if(s==="close-card"){this.selected=null,this.logOpen=null,this.syncNodes(this.state?.nodes??[]),this.syncCard();return}if(s==="log"){if(!l)return;if(this.logOpen=this.logOpen===o?null:o,this.logOpen&&this.adapter)try{let c=await this.adapter.getJobDetails(o),g=[c?.stdout_tail,c?.stderr_tail].filter(m=>!!m).join(`
`).split(/\r?\n/).filter(Boolean);g.length&&(l.logTail=g.slice(-8))}catch{}this.syncCard();return}if(s==="summary"){this.summaryOpen=this.summaryOpen===o?null:o,this.syncCard();return}if(s==="cancel"){let c=`cancel:${o}`;if(this.confirmKey!==c){this.armCancel(c),this.syncCard();return}if(this.armCancel(null),this.adapter)try{await this.adapter.cancelJob(o)}catch{await this.reload()}await this.reload();return}if(s==="takeover"){let c=l?.title??o,g=`\u8BF7\u63A5\u7BA1\u4EFB\u52A1 ${o||c}\uFF1A\u8BFB\u53D6\u5B83\u7684\u65E5\u5FD7\u5C3E\u4E0E\u56DB\u9879\u95E8\u7981\u7ED3\u679C\uFF0C\u5B9A\u4F4D\u6839\u56E0\uFF0C\u7ED9\u51FA\u4FEE\u590D\u65B9\u6848\u5E76\u5728\u539F\u5206\u652F\u5185\u5B9E\u73B0\u540E\u91CD\u65B0\u8DD1\u95E8\u7981\u3002`;if(this.adapter?.prefillOrSendPrompt)try{await this.adapter.prefillOrSendPrompt(g)}catch{}return}}async reload(){if(this.adapter)try{let t=await this.adapter.fetchState();t&&this.update(t)}catch{}}armCancel(t){this.confirmTimer!==void 0&&window.clearTimeout(this.confirmTimer),this.confirmTimer=void 0,this.confirmKey=t,t&&(this.confirmTimer=window.setTimeout(()=>{this.confirmKey=null,this.confirmTimer=void 0,this.syncCard()},1500))}syncProgress(t){let e=this.root.querySelector("[data-topo-progress]");e&&e.textContent!==t.progress&&(e.textContent=t.progress)}handleKey(t){let e=this.state;if(!e)return!1;let i=e.nodes;if(t.key==="Escape")return this.logOpen?(this.logOpen=null,this.syncCard(),!0):this.selected?(this.selected=null,this.syncNodes(i),this.syncCard(),!0):!1;if(i.length===0)return!1;let r=t.key==="ArrowRight"?[1,0]:t.key==="ArrowLeft"?[-1,0]:t.key==="ArrowDown"?[0,1]:t.key==="ArrowUp"?[0,-1]:null;if(!r){if(t.key==="Enter"&&this.selected){let o=this.nodeById(this.selected);if(o?.jobId&&(o.tone==="run"||o.tone==="verify"))return t.preventDefault(),this.logOpen=this.logOpen===o.jobId?null:o.jobId,this.syncCard(),!0;if(o?.jobId)return t.preventDefault(),this.summaryOpen=this.summaryOpen===o.jobId?null:o.jobId,this.syncCard(),!0}return!1}t.preventDefault();let s=this.nodeById(this.selected);if(!s)this.selected=i[0]?.id??null;else{let o=s.col,l=s.row,c=null,g=Number.POSITIVE_INFINITY;for(let m of i){if(m.id===s.id)continue;let h=m.col-o,d=m.row-l;if(r[0]!==0&&(h===0||Math.sign(h)!==Math.sign(r[0]))||r[1]!==0&&(d===0||Math.sign(d)!==Math.sign(r[1])))continue;let p=r[0]!==0?Math.abs(h)*10+Math.abs(d)*3:Math.abs(d)*10+Math.abs(h)*3;p<g&&(g=p,c=m)}c&&(this.selected=c.id)}return this.logOpen=null,this.summaryOpen=null,this.armCancel(null),this.syncNodes(i),this.syncCard(),!0}focusCanvas(){this.canvasEl.focus({preventScroll:!0})}};var ke={coarse:"\u7C97",balanced:"\u5747\u8861",fine:"\u7EC6"},Ti={coarse:"\u7C97",balanced:"\u5747",fine:"\u7EC6"},Dt=["balanced","fine","coarse"],Si={coarse:"\u5F3A\u8026\u5408\u4EFB\u52A1\u4EA4\u7ED9\u5355\u4E2A\u6267\u884C\u5668\u7AEF\u5230\u7AEF\u5B8C\u6210",balanced:"\u6309\u6A21\u5757\u3001\u524D\u540E\u7AEF\u4E0E\u5BA1\u67E5\u81EA\u7136\u8FB9\u754C\u62C6\u5206",fine:"\u62C6\u6210\u6700\u5C0F\u72EC\u7ACB\u6539\u52A8\uFF0C\u6700\u5927\u5316\u5E76\u884C\u4E0E\u77ED\u4E0A\u4E0B\u6587"},Ci={tripped:"failed",warn:"stalled",running:"executing",done:"completed",idle:"queued"};function Li(n){let t=Math.max(0,Math.round(n));return t<=0?"\u23F1 \u5DF2\u8FC7\u671F":`\u23F1 \u5269 ${Math.floor(t/60)}m${String(t%60).padStart(2,"0")}s`}var yt=class{root;options;adapter;mode;state=null;tab;open;granularity="balanced";granMenuOpen=!1;settingsOpen=!1;embeddedView;lastLifecycle="";pollTimer;slowTimer;polling=!1;destroyed=!1;onVisibility=()=>this.schedule();onResize=()=>this.syncNarrow();resizeObserver=null;syncNarrow(){let t=this.root.getBoundingClientRect().width||window.innerWidth;this.root.classList.toggle("is-narrow",t<560)}bar;pulseEl;pulseTextEl;pulseOrb;gaugeEl;ctxLabelEl;segbarEl;cacheLabelEl;narrowCacheEl;cacheDotEl;ttlEl;quickEl;granEl;granFullEl;granShortEl;granMenu;drawer;drawerBody;drawerFooter;tabTasksBtn;tabContextBtn;settings;gearBtn;scopeEl;toast;fullBtn;toggleBtn=null;topo=null;ledger=null;topoHost=null;ledgerHost=null;toastTimer;gleamTimer;constructor(t,e){this.root=t,this.options=e,this.adapter=e.adapter,this.mode=e.mode,this.tab=e.mode==="embedded"||e.startOpen?"tasks":null,this.open=!!e.startOpen,this.embeddedView=e.embeddedView??"cockpit",this.build(),this.bind(),this.update(xe()),this.options.manualPolling||(this.refresh(),this.schedule())}build(){let t=this.root;t.classList.add("gi-cockpit",`is-${this.mode}`),this.mode==="embedded"?t.innerHTML=`
        <div class="gi-embedded-shell">
          <div class="gi-bar is-embedded" data-bar>
            <div class="gi-group">
              <button class="gi-pill gi-pulse" type="button" data-pulse aria-label="\u6267\u884C\u8109\u51B2">
                <canvas class="gi-orb-16" width="16" height="16" data-pulse-orb data-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="16" aria-hidden="true"></canvas>
                <span class="gi-text" data-pulse-text>\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026</span>
              </button>
            </div>
            <div class="gi-group">
              <button class="gi-pill mono gi-center" type="button" data-gauge title="\u67E5\u770B\u4E0A\u4E0B\u6587\u4E0E\u7701 Token \u8D26\u672C">
                <span data-ctx-label>CTX \u2014</span>
                <span class="gi-mini-gauge" data-segbar></span>
                <span class="gi-narrow-cache" data-narrow-cache>\xB7 \u2014</span>
                <span class="gi-sep gi-wide">\xB7</span>
                <span class="gi-wide" data-cache-label>\u7F13\u5B58 \u2014</span>
                <span class="gi-cache-dot" data-cache-dot hidden></span>
                <span class="gi-ttl-chip" data-ttl hidden></span>
              </button>
            </div>
            <div class="gi-group right">
              <button class="gi-quick" type="button" data-quick hidden></button>
              <div class="gi-gran-wrap">
                <button class="gi-pill" type="button" data-gran title="\u5207\u6362\u4EFB\u52A1\u62C6\u5206\u7C92\u5EA6\uFF080 Token \u76F4\u5199 config.json\uFF09">
                  <span data-gran-full>\u7C92\u5EA6 \xB7 \u5747\u8861 \u25BE</span>
                  <span class="gi-gran-short" data-gran-short>\u5747 \u25BE</span>
                </button>
                <div class="gi-gran-menu" data-gran-menu hidden></div>
              </div>
              <button class="gi-icon-btn" type="button" data-toggle-view title="\u5207\u6362\u9A7E\u9A76\u8231\u4E0E\u5B8C\u6574\u8282\u70B9\u5217\u8868">\u21C4</button>
              <button class="gi-icon-btn" type="button" data-full title="\u5728\u5B8C\u6574 Agent Flow \u4E2D\u67E5\u770B">\u2197</button>
            </div>
          </div>
          <div class="gi-tabs" role="tablist">
            <button class="gi-tab" type="button" role="tab" data-tab-tasks>\u8C03\u5EA6\u62D3\u6251</button>
            <button class="gi-tab" type="button" role="tab" data-tab-context>\u4E0A\u4E0B\u6587\u4E0E\u7701 Token \u8D26\u672C</button>
            <button class="gi-gear" type="button" data-gear title="\u5FEB\u6377\u8BBE\u7F6E">\u2699</button>
          </div>
          <div class="gi-inline-body" data-drawer-body></div>
          <div class="gi-inline-foot" data-drawer-footer></div>
          <div class="gi-settings" data-settings hidden></div>
        </div>
        <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`:t.innerHTML=`
        <div class="gi-dock">
          <div class="gi-drawer" data-drawer hidden>
            <div class="gi-drawer-head">
              <div class="gi-tabs" role="tablist">
                <button class="gi-tab" type="button" role="tab" data-tab-tasks>\u8C03\u5EA6\u62D3\u6251</button>
                <button class="gi-tab" type="button" role="tab" data-tab-context>\u4E0A\u4E0B\u6587\u4E0E\u7701 Token \u8D26\u672C</button>
              </div>
              <div class="gi-head-right">
                <span class="mono gi-scope" data-scope></span>
                <button class="gi-gear" type="button" data-gear title="\u5FEB\u6377\u8BBE\u7F6E">\u2699</button>
                <button class="gi-close" type="button" data-close aria-label="\u5173\u95ED\u62BD\u5C49">\xD7</button>
              </div>
              <div class="gi-settings" data-settings hidden></div>
            </div>
            <div class="gi-drawer-body" data-drawer-body></div>
            <div class="gi-drawer-foot" data-drawer-footer></div>
          </div>
          <div class="gi-bar" data-bar>
            <div class="gi-group">
              <button class="gi-pill gi-pulse" type="button" data-pulse aria-label="\u6267\u884C\u8109\u51B2">
                <canvas class="gi-orb-16" width="16" height="16" data-pulse-orb data-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="16" aria-hidden="true"></canvas>
                <span class="gi-text" data-pulse-text>\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026</span>
              </button>
            </div>
            <div class="gi-group">
              <button class="gi-pill mono gi-center" type="button" data-gauge title="\u67E5\u770B\u4E0A\u4E0B\u6587\u4E0E\u7701 Token \u8D26\u672C">
                <span data-ctx-label>CTX \u2014</span>
                <span class="gi-mini-gauge" data-segbar></span>
                <span class="gi-narrow-cache" data-narrow-cache>\xB7 \u2014</span>
                <span class="gi-sep gi-wide">\xB7</span>
                <span class="gi-wide" data-cache-label>\u7F13\u5B58 \u2014</span>
                <span class="gi-cache-dot" data-cache-dot hidden></span>
                <span class="gi-ttl-chip" data-ttl hidden></span>
              </button>
            </div>
            <div class="gi-group right">
              <button class="gi-quick" type="button" data-quick hidden></button>
              <div class="gi-gran-wrap">
                <button class="gi-pill" type="button" data-gran title="\u5207\u6362\u4EFB\u52A1\u62C6\u5206\u7C92\u5EA6\uFF080 Token \u76F4\u5199 config.json\uFF09">
                  <span data-gran-full>\u7C92\u5EA6 \xB7 \u5747\u8861 \u25BE</span>
                  <span class="gi-gran-short" data-gran-short>\u5747 \u25BE</span>
                </button>
                <div class="gi-gran-menu" data-gran-menu hidden></div>
              </div>
              <button class="gi-icon-btn" type="button" data-full title="\u6253\u5F00\u5B8C\u6574 Agent Flow">\u2197</button>
            </div>
          </div>
        </div>
        <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`;let e=i=>t.querySelector(i);this.bar=e("[data-bar]"),this.pulseEl=e("[data-pulse]"),this.pulseTextEl=e("[data-pulse-text]"),this.pulseOrb=e("[data-pulse-orb]"),this.gaugeEl=e("[data-gauge]"),this.ctxLabelEl=e("[data-ctx-label]"),this.segbarEl=e("[data-segbar]"),this.cacheLabelEl=e("[data-cache-label]"),this.narrowCacheEl=e("[data-narrow-cache]"),this.cacheDotEl=e("[data-cache-dot]"),this.ttlEl=e("[data-ttl]"),this.quickEl=e("[data-quick]"),this.granEl=e("[data-gran]"),this.granFullEl=e("[data-gran-full]"),this.granShortEl=e("[data-gran-short]"),this.granMenu=e("[data-gran-menu]"),this.drawerBody=e("[data-drawer-body]"),this.drawerFooter=e("[data-drawer-footer]"),this.tabTasksBtn=e("[data-tab-tasks]"),this.tabContextBtn=e("[data-tab-context]"),this.settings=e("[data-settings]"),this.gearBtn=e("[data-gear]"),this.scopeEl=e("[data-scope]"),this.toast=e("[data-toast]"),this.fullBtn=e("[data-full]"),this.drawer=t.querySelector("[data-drawer]")??e(".gi-inline-body"),this.toggleBtn=t.querySelector("[data-toggle-view]"),this.options.fullPanelLabel&&(this.fullBtn.title=this.options.fullPanelLabel),this.granMenu.innerHTML=["coarse","balanced","fine"].map(i=>`<button class="gi-gran-opt" type="button" data-gran-opt="${i}"><strong>${i==="coarse"?"\u7C97\u7C92\u5EA6 (Coarse)":i==="balanced"?"\u5747\u8861 (Balanced)":"\u7EC6\u7C92\u5EA6 (Fine)"}</strong><span>${q(Si[i])}</span></button>`).join(""),this.settings.innerHTML=Ei(),gt(t)}bind(){this.pulseEl.addEventListener("click",()=>this.toggleTab("tasks")),this.pulseEl.addEventListener("mouseenter",()=>this.showPulseTip()),this.pulseEl.addEventListener("mouseleave",()=>this.hidePulseTip()),this.gaugeEl.addEventListener("click",()=>this.toggleTab("context")),this.cacheDotEl.addEventListener("click",t=>{t.stopPropagation(),this.toggleTab("context")}),this.ttlEl.addEventListener("click",t=>{t.stopPropagation(),this.toggleTab("context")}),this.quickEl.addEventListener("click",()=>{this.quickAction()}),this.granEl.addEventListener("click",t=>{t.stopPropagation(),this.granMenuOpen=!this.granMenuOpen,this.granMenu.hidden=!this.granMenuOpen}),this.granMenu.addEventListener("click",t=>{let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-gran-opt]");i?.dataset.granOpt&&this.setGranularity(i.dataset.granOpt)}),this.tabTasksBtn.addEventListener("click",()=>this.setTab("tasks")),this.tabContextBtn.addEventListener("click",()=>this.setTab("context")),this.gearBtn.addEventListener("click",t=>{t.stopPropagation(),this.settingsOpen=!this.settingsOpen,this.settings.hidden=!this.settingsOpen,this.gearBtn.classList.toggle("is-open",this.settingsOpen)}),this.settings.addEventListener("click",t=>{this.onSettingsClick(t)}),this.root.querySelector("[data-close]")?.addEventListener("click",()=>this.closeDrawer()),this.fullBtn.addEventListener("click",()=>this.openFullPanel()),this.toggleBtn?.addEventListener("click",()=>{let t=this.embeddedView==="cockpit"?"nodes":"cockpit";this.embeddedView=t,this.options.onToggleMode?.(t),this.root.classList.toggle("is-nodes",t==="nodes"),this.toggleBtn?.setAttribute("aria-pressed",String(t==="nodes"))}),this.root.addEventListener("keydown",t=>this.handleKey(t)),this.root.addEventListener("click",t=>{let e=t.target;e instanceof HTMLElement&&e.closest("[data-open-full]")&&this.openFullPanel()}),document.addEventListener("keydown",this.onDocumentKey),document.addEventListener("visibilitychange",this.onVisibility),window.addEventListener("resize",this.onResize),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.syncNarrow()),this.resizeObserver.observe(this.root)),this.syncNarrow(),this.root.addEventListener("click",t=>{let e=t.target;e instanceof HTMLElement&&(this.granMenuOpen&&!e.closest(".gi-gran-wrap")&&(this.granMenuOpen=!1,this.granMenu.hidden=!0),this.settingsOpen&&!e.closest("[data-settings]")&&!e.closest("[data-gear]")&&(this.settingsOpen=!1,this.settings.hidden=!0,this.gearBtn.classList.remove("is-open")))})}onDocumentKey=t=>{if(this.mode!=="drawer"||this.destroyed)return;if((t.metaKey||t.ctrlKey)&&t.shiftKey){if(t.key==="g"||t.key==="G"){t.preventDefault(),this.open?this.closeDrawer():this.toggleTab(this.smartTab());return}if(t.code==="Digit1"||t.code==="Digit2"){t.preventDefault(),this.openTab(t.code==="Digit1"?"tasks":"context");return}if(t.code==="Period"||t.key==="."||t.key===">"){t.preventDefault();let i=Dt[(Dt.indexOf(this.granularity)+1)%Dt.length];this.setGranularity(i);return}}if(t.key==="Escape"){if(this.settingsOpen){this.settingsOpen=!1,this.settings.hidden=!0,this.gearBtn.classList.remove("is-open");return}if(this.granMenuOpen){this.granMenuOpen=!1,this.granMenu.hidden=!0;return}this.open&&(this.tab==="tasks"||this.tab==="context")&&this.closeDrawer()}};handleKey(t){this.tab!=="tasks"||!this.topo||this.topo.handleKey(t)&&t.stopPropagation()}schedule(){if(this.destroyed||this.options.manualPolling)return;if(this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.pollTimer=void 0,this.slowTimer=void 0,document.hidden){this.slowTimer=window.setTimeout(()=>{this.refresh()},Math.max(this.options.pollMs??2500,1e4));return}let t=this.options.pollMs??2500;this.pollTimer=window.setTimeout(()=>{this.refresh()},t)}async refresh(){if(!(this.destroyed||this.polling)){this.polling=!0;try{let t=await this.adapter.fetchState();t?this.update(t):this.update({degraded:!0,lifecycle:"idle",pulseText:"\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026",pulseTip:"",granularity:this.granularity,projectName:"",progress:"",nodes:[],edges:[],hotspot:null,context:ye(),ledger:we(),usage:{fiveHour:{tokens:0,cost:null},sinceReset:{tokens:0,cost:null}}})}catch{this.markDegraded()}finally{this.polling=!1,this.schedule()}}}markDegraded(){this.bar.classList.add("is-degraded"),this.pulseTextEl.textContent!=="\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026"&&(this.pulseTextEl.textContent="\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026"),et(this.pulseOrb,{orbState:"queued",vendor:"agy"})}update(t){this.destroyed||(this.state=t,this.granularity=t.granularity,this.renderBar(t),this.renderTabs(),this.renderBody(t),this.maybeGleam(t))}renderBar(t){this.bar.classList.toggle("is-degraded",t.degraded),this.bar.classList.toggle("is-coexist",!1),this.bar.classList.toggle("is-flowing",t.lifecycle==="running"),this.pulseEl.dataset.tone=t.lifecycle,this.pulseEl.className=`gi-pill gi-pulse is-${t.lifecycle}${this.open&&this.tab==="tasks"?" is-open":""}`,this.pulseTextEl.textContent!==t.pulseText&&(this.pulseTextEl.textContent=t.pulseText),et(this.pulseOrb,{orbState:Ci[t.lifecycle]??"queued",vendor:t.lifecycle==="done"?"codex":"agy"});let e=t.context,i=e.tokens>=e.warnLine||e.cacheHit!==null&&e.cacheHit<60?"bad":e.cacheHit!==null&&e.cacheHit<80?"warn":"";this.gaugeEl.className=`gi-pill mono gi-center${i?` is-${i}`:""}${this.open&&this.tab==="context"?" is-open":""}`,j(this.ctxLabelEl,`CTX ${Math.round(e.usedPct)}%`),j(this.cacheLabelEl,`\u7F13\u5B58 ${e.cacheHit===null?"\u2014":`${Math.round(e.cacheHit)}%`}`),j(this.narrowCacheEl,`\xB7 ${e.cacheHit===null?"\u2014":`${Math.round(e.cacheHit)}%`}`);let r=Math.max(1,Math.round(e.usedPct/100*8)),s=Array.from({length:8},(l,c)=>{let g=c<r;return`<i class="${g?"on":""}${g&&i?` ${i}`:""}"></i>`}).join("");this.segbarEl.innerHTML!==s&&(this.segbarEl.innerHTML=s),this.cacheDotEl.hidden=!e.cacheDrop,this.ttlEl.hidden=!e.ttlRisk,e.ttlRisk&&j(this.ttlEl,Li(e.ttlLeftSec)),this.ttlEl.classList.toggle("is-dead",e.ttlLeftSec<=0);let o=this.quickActionFor(t);this.quickEl.hidden=!o,o&&(this.quickEl.textContent=o.label,this.quickEl.className=`gi-quick is-${o.kind}`),j(this.granFullEl,`\u7C92\u5EA6 \xB7 ${ke[this.granularity]} \u25BE`),j(this.granShortEl,`${Ti[this.granularity]} \u25BE`);for(let l of this.granMenu.querySelectorAll("[data-gran-opt]"))l.classList.toggle("is-selected",l.dataset.granOpt===this.granularity);this.scopeEl&&j(this.scopeEl,`${t.projectName||"geminiron"} \xB7 ${this.granularity}`),this.root.classList.toggle("is-embedded-nodes",this.embeddedView==="nodes")}renderTabs(){let t=this.state?.nodes.filter(e=>e.col===1).length??0;j(this.tabTasksBtn,`\u8C03\u5EA6\u62D3\u6251${t?` (${t})`:""}`),this.tabTasksBtn.classList.toggle("is-active",this.tab==="tasks"),this.tabContextBtn.classList.toggle("is-active",this.tab==="context")}renderBody(t){if(this.mode==="drawer"){let r=this.open&&this.tab!==null;if(this.drawer.hidden=!r,!r)return}else if(this.embeddedView==="nodes")return;let e=this.tab??"tasks";this.mode==="embedded"&&(this.drawer.hidden=!1);let i=e==="tasks"?this.ensureTopoHost():this.ensureLedgerHost();e==="tasks"?(this.topo?.update(t),this.ledgerHost&&(this.ledgerHost.hidden=!0),i.hidden=!1,this.drawerFooter.classList.add("gi-topo-footer"),j(this.drawerFooter,t.progress),this.mode==="embedded"&&(this.drawerFooter.innerHTML=`<span>${q(t.progress)}</span><button class="gi-btn quiet" type="button" data-open-full>\u5728 Agent Flow \u5C55\u5F00\u5168\u56FE \u2197</button>`)):(this.ledger?.update(t),this.topoHost&&(this.topoHost.hidden=!0),i.hidden=!1,this.drawerFooter.classList.remove("gi-topo-footer"),this.drawerFooter.innerHTML="")}ensureTopoHost(){if(this.topoHost)return this.topoHost;let t=document.createElement("div");return t.className="gi-topo-host",this.drawerBody.appendChild(t),this.topoHost=t,this.topo=new xt(t,{adapter:this.adapter,compact:this.mode==="embedded",showFooter:this.mode!=="embedded",onOpenFull:()=>this.openFullPanel()}),t}ensureLedgerHost(){if(this.ledgerHost)return this.ledgerHost;let t=document.createElement("div");return t.className="gi-ledger-host",this.drawerBody.appendChild(t),this.ledgerHost=t,this.ledger=new kt(t,{adapter:this.adapter,compact:this.mode==="embedded",notify:e=>this.showToast(e),onOpenUsage:()=>this.adapter.openFullPanel?.("context_monitor")}),t}maybeGleam(t){t.lifecycle==="done"&&this.lastLifecycle!=="done"&&(this.bar.classList.remove("is-gleam"),this.bar.offsetWidth,this.bar.classList.add("is-gleam"),this.gleamTimer!==void 0&&window.clearTimeout(this.gleamTimer),this.gleamTimer=window.setTimeout(()=>this.bar.classList.remove("is-gleam"),620)),this.lastLifecycle=t.lifecycle}quickActionFor(t){return t.lifecycle==="tripped"?{kind:"takeover",label:"\u63A5\u7BA1",act:"takeover"}:t.context.ttlRisk||t.context.tokens>=t.context.warnLine?{kind:"compact",label:"/compact",act:"compact"}:t.lifecycle==="warn"?{kind:"takeover",label:"\u63A5\u7BA1",act:"takeover"}:null}async quickAction(){if(!this.state)return;let t=this.quickActionFor(this.state);if(!t)return;if(t.act==="compact"){await this.prefill("/compact \u8BF7\u538B\u7F29\u5F53\u524D\u4F1A\u8BDD\u4E0A\u4E0B\u6587\uFF1A\u4FDD\u7559\u5173\u952E\u51B3\u7B56\u3001\u5C1A\u672A\u4EA4\u4ED8\u7684\u4EFB\u52A1\u6E05\u5355\u4E0E\u95E8\u7981\u7ED3\u679C\uFF0C\u5176\u4F59\u7EC6\u8282\u4E22\u5F03\u3002");return}let i=this.state.hotspot?.jobId??"";await this.prefill(`\u8BF7\u63A5\u7BA1\u4EFB\u52A1 ${i}\uFF1A\u8BFB\u53D6\u5B83\u7684\u65E5\u5FD7\u5C3E\u4E0E\u56DB\u9879\u95E8\u7981\u7ED3\u679C\uFF0C\u5B9A\u4F4D\u6839\u56E0\uFF0C\u7ED9\u51FA\u4FEE\u590D\u65B9\u6848\u5E76\u5728\u539F\u5206\u652F\u5185\u5B9E\u73B0\u540E\u91CD\u65B0\u8DD1\u95E8\u7981\u3002`)}async prefill(t){if(!this.adapter.prefillOrSendPrompt){this.showToast("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u81EA\u52A8\u9884\u586B\uFF0C\u8BF7\u624B\u52A8\u8F93\u5165\u5EFA\u8BAE\u6307\u4EE4\u3002");return}try{await this.adapter.prefillOrSendPrompt(t),this.showToast("\u5DF2\u9884\u586B\u6307\u4EE4\u5E76\u805A\u7126\u8F93\u5165\u6846 \xB7 \u6309 \u21B5 \u53D1\u9001\uFF08\u672A\u81EA\u52A8\u53D1\u9001\uFF09"),this.mode==="drawer"&&this.closeDrawer()}catch{this.showToast("\u9884\u586B\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u8F93\u5165\u6307\u4EE4\u3002")}}async setGranularity(t){if(t===this.granularity){this.granMenuOpen=!1,this.granMenu.hidden=!0;return}this.granularity=t,this.granMenuOpen=!1,this.granMenu.hidden=!0,this.state&&(this.state={...this.state,granularity:t}),this.renderBar(this.state??xe());try{await this.adapter.setGranularity(t),this.showToast(`\u7C92\u5EA6\u5DF2\u5207\u6362\u4E3A\u300C${ke[t]}\u300D\xB7 0 Token \u5373\u65F6\u751F\u6548`)}catch{this.showToast("\u7C92\u5EA6\u5207\u6362\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002")}this.refresh()}async onSettingsClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-setting]");if(i?.dataset.setting){let s=i.dataset.setting,o=i.getAttribute("aria-checked")!=="true";i.setAttribute("aria-checked",String(o)),i.classList.toggle("is-on",o);try{s==="coexist"?(this.bar.classList.toggle("is-coexist",o),await this.adapter.updateMonitorSettings({coexist_compact:o})):s==="ttl"?await this.adapter.updateMonitorSettings({ttl_countdown:o}):s==="theme"&&await this.adapter.updateMonitorSettings({theme:o?"dark":"light"})}catch{this.showToast("\u8BBE\u7F6E\u540C\u6B65\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002")}return}let r=e.closest("[data-thresh]");if(r?.dataset.thresh){let s=Number(r.dataset.thresh);if(!Number.isFinite(s))return;for(let o of this.settings.querySelectorAll("[data-thresh]"))o.classList.toggle("is-active",o===r);try{await this.adapter.updateMonitorSettings({compact_warn_tokens:s}),this.showToast(`\u9884\u8B66\u7EBF\u5DF2\u66F4\u65B0\u4E3A ${Math.round(s/1e3)}K \xB7 0 Token \u76F4\u5199\u8BBE\u7F6E`),this.refresh()}catch{this.showToast("\u9884\u8B66\u7EBF\u66F4\u65B0\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002")}}}openFullPanel(){if(this.adapter.openFullPanel){this.adapter.openFullPanel("agent_flow");return}this.showToast("\u5F53\u524D\u5BBF\u4E3B\u672A\u5F00\u653E\u5B8C\u6574\u9762\u677F\u3002")}smartTab(){return this.state&&this.state.lifecycle==="idle"&&!this.state.context.ttlRisk?"context":"tasks"}toggleTab(t){if(this.mode==="embedded"){this.embeddedView==="nodes"&&(this.embeddedView="cockpit",this.root.classList.toggle("is-embedded-nodes",!1),this.toggleBtn?.setAttribute("aria-pressed","false")),this.tab=t,this.renderTabs(),this.state&&this.renderBody(this.state);return}this.open&&this.tab===t?this.closeDrawer():this.openTab(t)}openTab(t){this.tab=t,this.open=!0,this.renderTabs(),this.state&&(this.renderBar(this.state),this.renderBody(this.state)),t==="tasks"&&window.setTimeout(()=>this.topo?.focusCanvas(),0)}setTab(t){this.tab!==t&&(this.tab=t,this.renderTabs(),this.state&&this.renderBody(this.state))}closeDrawer(){this.open=!1,this.tab=null,this.settingsOpen=!1,this.settings.hidden=!0,this.gearBtn.classList.remove("is-open"),this.granMenuOpen=!1,this.granMenu.hidden=!0,this.drawer.hidden=!0,this.state&&this.renderBar(this.state),this.renderTabs()}showPulseTip(){this.state&&this.showToast(this.state.pulseTip||this.state.pulseText)}hidePulseTip(){this.toast&&!this.toast.dataset.sticky&&(this.toast.hidden=!0)}showToast(t){t&&(this.toast.textContent=t,this.toast.hidden=!1,this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.toastTimer=window.setTimeout(()=>{this.toast.hidden=!0},2400))}setEmbeddedView(t){this.mode!=="embedded"||this.embeddedView===t||(this.embeddedView=t,this.toggleBtn?.setAttribute("aria-pressed",String(t==="nodes")),this.root.classList.toggle("is-nodes",t==="nodes"),this.root.classList.toggle("is-embedded-nodes",t==="nodes"),t==="nodes"?this.tab=null:this.state&&this.openTab("tasks"))}dispose(){this.destroyed=!0,this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.gleamTimer!==void 0&&window.clearTimeout(this.gleamTimer),document.removeEventListener("keydown",this.onDocumentKey),document.removeEventListener("visibilitychange",this.onVisibility),window.removeEventListener("resize",this.onResize),this.resizeObserver?.disconnect(),this.resizeObserver=null,this.topo?.dispose(),this.ledger?.dispose()}};function j(n,t){n.textContent!==t&&(n.textContent=t)}function Ei(){return`
    <div class="gi-settings-title">\u5FEB\u6377\u8BBE\u7F6E \xB7 0 Token \u5373\u65F6\u751F\u6548</div>
    <div class="gi-settings-row">
      <div><strong>\u5171\u5B58\u7CBE\u7B80\u6A21\u5F0F</strong><span>\u9690\u85CF L1 \u4E2D\u533A\u91CD\u590D\u6CB9\u8868\uFF0C\u4E0E\u5176\u5B83\u4EEA\u8868\u96F6\u51B2\u7A81</span></div>
      <button class="gi-switch" type="button" role="switch" aria-checked="false" data-setting="coexist"><span></span></button>
    </div>
    <div class="gi-settings-hr"></div>
    <div class="gi-settings-row col">
      <div><strong>\u4E0A\u4E0B\u6587\u9884\u8B66\u7EBF</strong><span>\u8FBE\u5230\u9608\u503C\u540E\u6E29\u548C\u63D0\u9192\u7626\u8EAB\u6216\u6536\u53E3</span></div>
      <div class="gi-seg-mini" data-thresh-group>
        <button type="button" data-thresh="100000">100K</button>
        <button type="button" data-thresh="150000" class="is-active">150K</button>
        <button type="button" data-thresh="200000">200K</button>
      </div>
    </div>
    <div class="gi-settings-hr"></div>
    <div class="gi-settings-row">
      <div><strong>\u7F13\u5B58 TTL \u4E8B\u524D\u5012\u8BA1\u65F6</strong><span>\u4E0A\u4E0B\u6587\u8F83\u5927\u4E14\u4E34\u8FD1\u8FC7\u671F\u65F6\u6E29\u548C\u63D0\u9192</span></div>
      <button class="gi-switch is-on" type="button" role="switch" aria-checked="true" data-setting="ttl"><span></span></button>
    </div>
    <div class="gi-settings-row">
      <div><strong>\u5916\u89C2\u4E3B\u9898</strong><span>\u6DF1\u8272 / \u6D45\u8272\u624B\u52A8\u5207\u6362</span></div>
      <button class="gi-switch is-on" type="button" role="switch" aria-checked="true" data-setting="theme"><span></span></button>
    </div>`}function ye(){return{conversationId:"",hasData:!1,tokens:0,windowLimit:1e6,usedPct:0,warnLine:15e4,reservePct:5,cacheHit:null,cacheDrop:!1,latestColdStart:!1,ttlRisk:!1,ttlLeftSec:0,idleSec:null,segments:[],turns:[],turnSource:"none",compactAt:null,compactionCount:0,settings:{}}}function we(){return{brainTokens:null,brainTurns:null,localTokens:0,localTurns:0,localCost:null,offloadPct:null,savedTokens:null,savedNote:""}}function xe(){return{lifecycle:"idle",pulseText:"\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026",pulseTip:"",granularity:"balanced",projectName:"",progress:"",nodes:[],edges:[],hotspot:null,context:ye(),ledger:we(),usage:{fiveHour:{tokens:0,cost:null},sinceReset:{tokens:0,cost:null}},degraded:!0}}function L(n){return n!==null&&typeof n=="object"&&!Array.isArray(n)?n:{}}function D(n){return Array.isArray(n)?n:[]}function a(n,...t){for(let e of t)if(n[e]!==void 0&&n[e]!==null)return n[e]}function R(n,t=""){return typeof n=="string"?n.trim():typeof n=="number"&&Number.isFinite(n)?String(n):t}function v(n){if(typeof n=="number"&&Number.isFinite(n))return n;if(typeof n=="string"&&n.trim()){let t=Number(n);return Number.isFinite(t)?t:null}return null}function G(n){return typeof n=="boolean"?n:typeof n=="string"?/^(1|true|yes|on)$/i.test(n.trim()):!1}function K(n){let t=v(n);return t===null?null:t>0&&t<=1?t*100:t}function Mt(n,t,e){return Math.min(e,Math.max(t,n))}function C(...n){for(let t of n){let e=R(t);if(e)return e}return""}function _i(n){let t=R(n).toLowerCase();return t==="coarse"||t==="\u7EC6"||t==="\u7C97"?t==="\u7EC6"?"fine":"coarse":t==="fine"?"fine":"balanced"}function qt(n){let t=R(n).toLowerCase();return t==="tripped"||t==="trip"||t==="fault"||t==="p0"?"tripped":t==="warn"||t==="warning"||t==="stalled"||t==="p1"?"warn":t==="running"||t==="busy"||t==="p2"?"running":t==="done"||t==="ready"||t==="complete"||t==="p3"?"done":t==="idle"||t==="quiet"||t==="p4"?"idle":null}function Jt(n){let t=Math.max(0,Math.floor(n));return t>=3600?`${Math.floor(t/3600)}h${Math.floor(t%3600/60)}m`:t>=60?`${Math.floor(t/60)}m${String(t%60).padStart(2,"0")}s`:`${t}s`}var $i=/running|active|executing|working|in_progress|in-progress|started|queued|pending|dispatching/;function Hi(n){return D(n).map(t=>{let e=L(t),i=C(a(e,"label","title","name","key","id"));return i?{name:C(a(e,"name","key","id"),i),label:i,status:R(a(e,"status","state"),"unknown").toLowerCase()}:null}).filter(t=>t!==null)}var Oi=/^[\sMADRCU?!]{1,3}\s+/;function Ri(n){if(typeof n=="string"){let i=n.trim();return i?(i=i.replace(Oi,"").trim(),i=(i.includes(" -> ")?i.split(" -> ").pop()??i:i).replace(/^"|"$/g,"").trim(),i?{path:i,additions:0,deletions:0,outside:!1}:null):null}let t=L(n),e=C(a(t,"path","file","name"));return e?{path:e,additions:Math.max(0,v(a(t,"additions","added","add","insertions"))??0),deletions:Math.max(0,v(a(t,"deletions","deleted","del","removed"))??0),outside:G(a(t,"outside","outside_allowed_paths"))}:null}function Me(n,t){return D(n).map(e=>{let i=Ri(e);return i?(i.outside=i.outside||t.includes(i.path),i):null}).filter(e=>e!==null)}function ut(n){if(Array.isArray(n))return n.map(e=>R(e)).filter(Boolean).slice(-40);let t=R(n);return t?t.split(/\r?\n/).filter(Boolean).slice(-40):[]}function Pi(n){let t=L(n),e=C(a(t,"id","job_id","task_id","subtask_id"));if(!e)return null;let i=R(a(t,"status","state"),"unknown").toLowerCase(),r=L(a(t,"verification","verification_gate")),s=L(a(t,"telemetry","usage")),o=L(t.logs),l=L(a(r,"diff_scope","diffScope")),c=D(a(l,"outside_allowed_paths","outsideAllowedPaths")).map(k=>R(k)).filter(Boolean),g=v(a(l,"files_changed","filesChanged")),m=g!==null?{filesChanged:g,insertions:v(a(l,"insertions","added"))??0,deletions:v(a(l,"deletions","deleted"))??0,outside:c}:null,h=L(a(r,"review")),d=R(a(h,"status"),"not_required").toLowerCase(),p=Object.keys(h).length>0?{status:d,crossReviewed:G(a(h,"cross_reviewed","crossReviewed")),reviewer:C(a(h,"reviewer_executor","reviewerExecutor")),summary:C(a(h,"summary"))}:null,b=Me(a(t,"changed_files","changedFiles","files"),c),f=v(a(t,"idle_sec","idleSec"))??0,u=C(a(t,"activity_label","activityLabel","activity"),a(t,"status_text","statusText"));return{id:e,title:C(a(t,"task_title","taskTitle","title"),"\u6267\u884C\u4EFB\u52A1"),batchId:C(a(t,"batch_id","batchId")),executor:R(a(t,"executor","agent"),"codex").toLowerCase(),vendor:dt(R(a(t,"vendor","executor","agent"))),status:i,stage:R(a(t,"stage"),""),orbState:ct(R(a(t,"orb_state","orbState"))),loopHealth:R(a(t,"loop_health","loopHealth"),"ok").toLowerCase(),idleSec:f,summary:C(a(t,"summary","summary_preview","summaryPreview","last_message","lastMessage","message")),activity:u||(i==="unknown"?"\u7B49\u5F85\u8C03\u5EA6":""),startedAt:v(a(t,"started_at","startedAt")),finishedAt:v(a(t,"finished_at","finishedAt")),checks:Hi(r.checks),gateStatus:R(a(r,"gate_status","gateStatus")).toLowerCase(),diffStat:C(a(t,"diff_stat","diffStat")),elapsedSec:Math.max(0,v(a(t,"elapsed_sec","elapsedSec"))??0),diffScope:m,review:p,files:b,logTail:[...ut(a(t,"stdout_tail","stdoutTail")),...ut(o.stdout),...ut(a(t,"stderr_tail","stderrTail")),...ut(o.stderr)].slice(-40),tokens:v(a(s,"total_tokens","totalTokens"))??(v(a(s,"input_tokens","inputTokens"))??0)+(v(a(s,"output_tokens","outputTokens"))??0),turns:v(a(s,"turns"))??0,cost:v(a(s,"cost_usd","costUsd")),cacheHit:K(a(s,"cache_hit_rate","cacheHitRate"))}}var Te=[{key:"unit",label:"\u5355\u6D4B",re:/unit|test|spec|vitest|jest|pytest|单测|测试/i},{key:"type",label:"\u7C7B\u578B\u68C0\u67E5",re:/type|tsc|类型/i},{key:"build",label:"\u6784\u5EFA",re:/build|bundle|compile|构建/i},{key:"scope",label:"\u8303\u56F4",re:/scope|path|diff|range|范围/i}];function jt(n){let t=n.toLowerCase();return t==="passed"||t==="pass"||t==="ok"||t==="success"?"pass":t==="failed"||t==="fail"||t==="error"?"fail":t==="warning"||t==="warn"?"warn":t==="pending"||t==="unknown"?"pending":"missing"}function St(n){let t=Te.map(i=>{let r=n.checks.find(s=>i.re.test(s.name)||i.re.test(s.label));return{key:i.key,label:i.label,status:r?jt(r.status):"missing"}}),e=t.find(i=>i.key==="scope");return e&&e.status==="missing"&&n.diffScope&&(e.status=n.diffScope.outside.length?"warn":"pass"),t}function Vt(n){if(!n.review)return null;let t=n.review.status,e=t==="approved"?"approved":t==="changes_requested"||t==="rejected"?"rejected":t==="pending"?"pending":"none";return e==="none"&&!n.review.crossReviewed?null:{status:e,summary:n.review.summary,implementer:st(n.vendor),reviewer:n.review.reviewer?zi(n.review.reviewer):"\u8DE8\u5F15\u64CE\u5BA1\u67E5"}}function zi(n){let t=n.toLowerCase();return t.includes("claude")||t.includes("anthropic")?"Claude":t.includes("codex")||t.includes("openai")||t.includes("gpt")?"Codex":t.includes("agy")||t.includes("gemini")||t.includes("google")?"AGY":n}function st(n){return n==="claude"?"Claude":n==="agy"?"AGY":"Codex"}function it(n){return $i.test(n.status)||n.orbState==="executing"||n.orbState==="thinking"||n.orbState==="verifying"}function ot(n){return/(^|_)(done|completed|complete|success|succeeded|passed|finished)($|_)/.test(n.status)||n.orbState==="completed"}function Z(n){return n.loopHealth==="tripped"||/fail|error|cancel|timeout|blocked|tripped/.test(n.status)||n.orbState==="failed"}function U(n){return n.loopHealth==="warning"||n.orbState==="stalled"||n.orbState==="slow_warn"||n.idleSec>=180}function Tt(n){return n.gateStatus==="failed"||n.review?.status==="changes_requested"||n.review?.status==="rejected"?!0:St(n).some(t=>t.status==="fail")}function Se(n){return n.gateStatus==="warning"?!0:St(n).some(t=>t.status==="warn")}function Ai(n){return n.some(t=>t.loopHealth==="tripped"||Z(t)||Tt(t))?"tripped":n.some(t=>U(t)||Se(t))?"warn":n.some(it)?"running":n.length>0&&n.every(ot)?"done":"idle"}var Fi=new Set(["run","verify"]);function Ce(n){return n.loopHealth==="tripped"||Z(n)?"fail":U(n)?"warn":ot(n)?"pass":n.orbState==="verifying"||n.stage==="verify"?"verify":it(n)?"run":"queued"}function Le(n){return n.orbState?n.orbState:n.loopHealth==="tripped"||Z(n)?"failed":U(n)?"stalled":ot(n)?"completed":n.stage==="verify"||n.status.includes("verif")?"verifying":it(n)?"executing":"queued"}function Ee(n){return n.loopHealth==="tripped"?"\u5DF2\u7194\u65AD":Z(n)?"\u5931\u8D25":U(n)?"\u5361\u987F":ot(n)?"\u2713 \u5DF2\u901A\u8FC7":n.orbState==="verifying"||n.stage==="verify"?"\u9A8C\u8BC1\u4E2D":it(n)?"\u6267\u884C\u4E2D":"\u6392\u961F\u4E2D"}function Ni(n){return n.activity?n.activity:n.loopHealth==="tripped"?"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u5E76\u7B49\u5F85\u5904\u7406\u3002":U(n)&&n.idleSec>0?`\u5DF2 ${Jt(n.idleSec)} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u6B63\u5728\u7B49\u5F85\u4E0B\u4E00\u6B65\u3002`:ot(n)?"\u5168\u90E8\u9A8C\u6536\u9879\u901A\u8FC7\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002":it(n)?"\u6B63\u5728\u6267\u884C\uFF0C\u8FDB\u5EA6\u4F1A\u81EA\u52A8\u5237\u65B0\u3002":"\u7B49\u5F85\u4E0A\u6E38\u4EFB\u52A1\u5B8C\u6210\u540E\u5F00\u59CB\u3002"}function Ii(n,t){if(n.length===0)return{nodes:[],edges:[]};let e=n.slice().sort((p,b)=>{let f=u=>Z(u)||U(u)?0:it(u)?1:2;return f(p)-f(b)}).slice(0,4),o=[{id:"brain",title:"AGY \u5927\u8111",subtitle:"\u89C4\u5212\u4E0E\u6C47\u603B",vendor:"agy",orbState:t==="tripped"?"failed":t==="warn"?"stalled":t==="running"?"thinking":t==="done"?"completed":"queued",tone:t==="tripped"?"fail":t==="warn"?"warn":t==="running"?"run":t==="done"?"pass":"queued",pill:t==="tripped"?"\u7194\u65AD\u6B62\u635F":t==="warn"?"\u7B49\u5F85\u51B3\u7B56":t==="running"?"\u8C03\u5EA6\u4E2D":t==="done"?"\u672C\u8F6E\u5DF2\u6C47\u603B":"\u5F85\u547D",col:0,row:0,jobId:"",status:t,gateStatus:"missing",diffStat:"",elapsedSec:0,activity:"",note:t==="running"?"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u96F6 Token \u540E\u53F0\u7B49\u5F85\u6279\u6B21\u7ED3\u679C\u3002":t==="tripped"?"\u5DF2\u505C\u6B62\u6D3E\u53D1\u65B0\u4EFB\u52A1 \xB7 \u7B49\u5F85\u4F60\u51B3\u5B9A\u662F\u5426\u63A5\u7BA1\u4FEE\u590D\u3002":t==="done"?"\u672C\u8F6E\u7ED3\u679C\u5DF2\u6C47\u603B \xB7 \u968F\u65F6\u53EF\u4EE5\u5F00\u59CB\u4E0B\u4E00\u6279\u9700\u6C42\u3002":"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u968F\u65F6\u5F85\u547D\u3002",gates:[],review:null,files:[],logTail:[],summary:""}];e.forEach((p,b)=>{o.push({id:`job:${p.id}`,title:`${st(p.vendor)} \xB7 ${p.title}`,subtitle:p.executor,vendor:p.vendor,orbState:Le(p),tone:Ce(p),pill:Ee(p),col:1,row:b,jobId:p.id,status:p.status,gateStatus:jt(p.gateStatus),diffStat:p.diffStat,elapsedSec:p.elapsedSec,activity:Ni(p),note:"",gates:St(p),review:Vt(p),files:p.files,logTail:p.logTail.length?p.logTail.slice(-8):[],summary:p.summary})});let l=e.map(Vt),c=l.some(p=>p!==null),g="queued",m="\u5F85\u5BA1\u67E5",h="queued";if(c){let p=l.some(u=>u?.status==="rejected"),b=l.some(u=>u?.status==="pending"),f=l.every(u=>u===null||u.status==="approved");p?(g="fail",m="\u6253\u56DE",h="failed"):b?(g="verify",m="\u5BA1\u67E5\u4E2D",h="verifying"):f&&(g="pass",m="\u2713 \u5DF2\u901A\u8FC7",h="completed"),o.push({id:"review",title:"\u8DE8\u5F15\u64CE\u5BA1\u67E5",subtitle:"\u72EC\u7ACB\u590D\u6838",vendor:"claude",orbState:h,tone:g,pill:m,col:2,row:0,jobId:"",status:"review",gateStatus:"missing",diffStat:"",elapsedSec:0,activity:"",note:l.find(u=>u?.summary)?.summary||"\u7531\u53E6\u4E00\u6267\u884C\u5668\u72EC\u7ACB\u590D\u6838\u5B9E\u73B0\u6B63\u786E\u6027\u4E0E\u56DE\u5F52\u98CE\u9669\u3002",gates:[],review:null,files:[],logTail:[],summary:""})}let d=[];for(let p of o.filter(b=>b.col===1))d.push({from:"brain",to:p.id,tone:p.tone}),c&&d.push({from:p.id,to:"review",tone:g});return{nodes:o,edges:d}}function Bi(n){let t=new Map;for(let o of n){let l=t.get(o.col)??[];l.push(o),t.set(o.col,l)}let e=[],i=t.get(0)??[],r=t.get(1)??[],s=t.get(2)??[];for(let o of r){for(let l of i)e.push({from:l.id,to:o.id,tone:o.tone});for(let l of s)e.push({from:o.id,to:l.id,tone:l.tone})}return e}function Di(n,t){return D(n).map(e=>{let i=L(e),r=C(a(i,"id","node_id","key"));if(!r)return null;let o=C(a(i,"job_id","jobId"))||(r!=="brain"&&r!=="review"&&t.some(k=>k.id===r)?r:""),l=t.find(k=>k.id===o),c=R(a(i,"state","orb_state","orbState")),g=v(a(i,"col","column")),m=R(a(i,"kind")).toLowerCase(),h=g===0?0:g===1?1:g===2?2:m==="brain"||r==="brain"?0:m==="reviewer"?2:1,d=R(a(i,"tone")).toLowerCase(),p=ct(c),f=d==="pass"||d==="run"||d==="warn"||d==="fail"||d==="queued"||d==="verify"?d:l?Ce(l):p==="failed"?"fail":p==="completed"?"pass":p==="stalled"||p==="slow_warn"?"warn":p==="verifying"?"verify":p==="executing"||p==="thinking"?"run":"queued",u=l?.files.length?l.files:Me(a(i,"changed_files","changedFiles","files"),l?.diffScope?.outside??[]);return{id:r,title:C(a(i,"title","name"),l?.title,"\u6267\u884C\u8282\u70B9"),subtitle:C(a(i,"subtitle","cap"),l?st(l.vendor):C(a(i,"executor"),"")),vendor:dt(C(a(i,"vendor"),a(i,"executor"),l?.executor)),orbState:p??(l?Le(l):"queued"),tone:f,pill:C(a(i,"pill","status_label","statusLabel"),l?Ee(l):""),col:h,row:v(a(i,"row"))??0,jobId:o,status:C(a(i,"status"),l?.status),gateStatus:jt(C(a(i,"gate_status","gateStatus"),l?.gateStatus)),diffStat:C(a(i,"diff_stat","diffStat"),l?.diffStat),elapsedSec:Math.max(0,v(a(i,"elapsed_sec","elapsedSec"))??l?.elapsedSec??0),activity:C(a(i,"activity"),l?.activity),note:C(a(i,"note","detail"),""),gates:l?St(l):[],review:l?Vt(l):null,files:u,summary:C(a(i,"summary"),l?.summary,a(i,"summary_excerpt","summaryExcerpt")),logTail:(()=>{let k=ut(a(i,"log_tail","logTail")).slice(-8);return k.length?k:l?.logTail.slice(-8)??[]})()}}).filter(e=>e!==null)}var Gt={system:"\u7CFB\u7EDF\u63D0\u793A",tools:"\u5185\u7F6E\u5DE5\u5177",mcp:"MCP & Skills",rules:"\u89C4\u5219\u4E0E\u8BB0\u5FC6",history:"\u5BF9\u8BDD\u5386\u53F2"},qi=["system","tools","mcp","rules","history"];function Gi(n,t){let e=`${n} ${t}`.toLowerCase();return/system[_\s-]*prompt|系统提示|系统指令/.test(e)?"system":/system[_\s-]*tool|内置工具|工具定义/.test(e)?"tools":/mcp|skill|工具服务|技能/.test(e)?"mcp":/memor|rule|规则|记忆|memory[_\s-]*file/.test(e)?"rules":/message|history|conversation|对话|历史/.test(e)?"history":null}function Vi(n){let t=new Map;for(let e of n){let i=t.get(e.key);i?(i.pct+=e.pct,i.tokens+=e.tokens):t.set(e.key,{...e})}return qi.map(e=>t.get(e)).filter(e=>e!==void 0)}function Ji(n,t,e){let i=[];for(let s of D(n.buckets)){let o=L(s),l=Gi(R(a(o,"key")),R(a(o,"label")));if(!l)continue;let c=v(a(o,"tokens"))??0,g=K(a(o,"pct"))??(e>0?c/e*100:0);i.push({key:l,label:Gt[l],pct:g,tokens:c})}let r=L(a(n,"segments","segs"));if(i.length===0&&Object.keys(r).length>0){let s={sys:"system",system:"system",tools:"tools",mcp:"mcp",rules:"rules",history:"history"};for(let[o,l]of Object.entries(r)){let c=s[o.toLowerCase()];if(!c)continue;let g=K(l)??0;i.push({key:c,label:Gt[c],pct:g,tokens:Math.round(t*g/100)})}}return i.length===0&&t>0&&i.push({key:"history",label:Gt.history,pct:e>0?t/e*100:0,tokens:t}),Vi(i)}function ji(n){return D(n.turns).map(t=>{let e=L(t);if(R(e.kind).toLowerCase()==="checkpoint")return{hit:0,gapSec:v(a(e,"gap_sec","gapSec")),newTokens:0,cold:!1,expected:!0,label:C(a(e,"label"),"\u538B\u7F29\u68C0\u67E5\u70B9")};let i=K(a(e,"cache_hit_rate","cacheHitRate","hit"));if(i===null)return null;let r=R(e.kind).toLowerCase();return{hit:Mt(i,0,100),gapSec:v(a(e,"gap_sec","gapSec")),newTokens:Math.max(0,(v(a(e,"input_tokens","inputTokens","total_prompt_tokens","totalPromptTokens"))??0)-(v(a(e,"cache_read_tokens","cacheReadTokens"))??0)),cold:G(a(e,"is_cold_start","isColdStart")),expected:r==="checkpoint"||G(a(e,"expected")),label:C(a(e,"label"),`\u7B2C ${v(a(e,"turn_number","turnNumber"))??0} \u8F6E`)}}).filter(t=>t!==null).slice(-12)}function Ki(n){return n.filter(t=>t.cacheHit!==null&&t.turns>0).slice(0,12).reverse().map(t=>({hit:Mt(t.cacheHit??0,0,100),gapSec:null,newTokens:t.tokens,cold:!1,expected:!1,label:t.title}))}function Ui(n){let t=0,e=0;for(let i of n)i.cacheHit===null||i.tokens<=0||(t+=i.cacheHit*i.tokens,e+=i.tokens);return e>0?t/e:null}function Wi(n){let t=v(a(n,"compact_at","compactAt","checkpoint_index"));if(t!==null)return t;let e=D(n.turns).findIndex(i=>R(L(i).kind).toLowerCase()==="checkpoint");return e>=0&&D(n.turns).length<=12?e:null}function Yi(n,t,e){let i=L(n),r=Math.max(1,v(a(i,"window_limit","windowLimit","context_window","contextWindow"))??1e6),s=Math.max(0,v(a(i,"total_tokens","totalTokens","total_used_tokens","totalUsedTokens","used_tokens","usedTokens","tokens"))??0),o=Mt(K(a(i,"used_pct","usedPct"))??s/r*100,0,100),l=Math.max(1,v(a(i,"warn_line","warnLine","compact_warn_tokens","compactWarnTokens"))??15e4),c=Mt(K(a(i,"autocompact_buffer_pct","autocompactBufferPct","reserve_pct","reservePct"))??5,0,40),g=L(a(i,"turn_summary","turnSummary")),m=K(a(i,"cache_hit_rate","cacheHitRate"))??K(a(g,"latest_cache_hit_rate","latestCacheHitRate"))??Ui(e),h=ji({...i,turns:a(i,"turns","recent_turns","recentTurns")}),d=h.length===0?Ki(e):[],p=h.length>0?h:d,b=v(a(i,"idle_sec","idleSec")),f=G(a(i,"is_latest_cold_start","isLatestColdStart")),u=G(a(i,"ttl_risk","ttlRisk","cache_ttl_risk","cacheTtlRisk"))||G(a(t,"ttl_risk","ttlRisk")),k=v(a(i,"ttl_remaining_sec","ttlRemainingSec","ttl_left_sec","ttlLeftSec","ttl_left","ttlLeft")),w=u&&b!==null?Math.max(0,300-b):0,y=k??w,S=G(a(i,"cache_drop","cacheDrop"))||G(a(g,"latest_is_cold_start","latestIsColdStart"))&&G(a(i,"unexpected_drop","unexpectedDrop")),M=D(i.buckets).length>0||Object.keys(L(a(i,"segments","segs"))).length>0;return{conversationId:C(a(i,"conversation_id","conversationId")),hasData:s>0||M||h.length>0||e.length>0,tokens:s,windowLimit:r,usedPct:o,warnLine:l,reservePct:c,cacheHit:m,cacheDrop:S,latestColdStart:f,ttlRisk:u,ttlLeftSec:y,idleSec:b,segments:Ji(i,s,r),turns:p,turnSource:h.length>0?"session":d.length>0?"executors":"none",compactAt:p===h?Wi(i):null,compactionCount:Math.max(0,v(a(i,"compaction_count","compactionCount"))??0),settings:L(a(i,"settings"))}}function Xi(n,t,e){let i=L(a(n,"ledger","savings_ledger","savingsLedger")),r=L(a(n,"context")),s=v(a(i,"local_tokens","localTokens","executor_tokens","executorTokens"))??v(a(r,"local_tokens","localTokens"))??t.reduce((f,u)=>f+u.tokens,0),o=v(a(i,"local_turns","localTurns","executor_turns","executorTurns"))??v(a(r,"local_turns","localTurns"))??t.reduce((f,u)=>f+u.turns,0),l=t.map(f=>f.cost).filter(f=>f!==null),c=v(a(i,"local_cost_usd","localCostUsd","executor_cost_usd","executorCostUsd"))??v(a(r,"local_cost_usd","localCostUsd"))??(l.length?l.reduce((f,u)=>f+u,0):null),g=v(a(i,"brain_tokens","brainTokens","antigravity_tokens","antigravityTokens"))??v(a(r,"brain_tokens","brainTokens"))??v(a(n,"brain_tokens","brainTokens"))??(e.hasData?e.tokens:null),m=v(a(i,"brain_turns","brainTurns","antigravity_turns","antigravityTurns"))??v(a(r,"brain_turns","brainTurns"))??v(a(L(r.turn_summary),"all_turns","allTurns"))??null,h=v(a(i,"offload_pct","offloadPct"))??v(a(r,"offload_pct","offloadPct"))??null,d=v(a(i,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??v(a(r,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??null,b=C(a(i,"saved_note","savedNote","callout"));return b||(g!==null&&s>0&&g+s>0?b=`\u672C\u5730\u6267\u884C\u5668\u5DF2\u627F\u63A5 ${Math.round(s/(g+s)*100)}% \u6267\u884C\u671F\u8BFB\u5199\u4E0A\u4E0B\u6587\uFF0C\u4E3B\u4F1A\u8BDD\u4EC5\u4FDD\u7559\u51B3\u7B56\u4E0E\u9A8C\u6536\u3002`:b="\u672C\u5730\u6267\u884C\u5668\u5728\u9694\u79BB\u73AF\u5883\u4E2D\u5B8C\u6210\u8BFB\u5199\u4E0E\u6D4B\u8BD5\uFF0C\u4E3B\u4F1A\u8BDD\u53EA\u63A5\u6536\u9A8C\u6536\u7ED3\u8BBA\u3002"),{brainTokens:g,brainTurns:m,localTokens:s,localTurns:o,localCost:c,offloadPct:h,savedTokens:d,savedNote:b}}function wt(n){let t=L(n);return{tokens:Math.max(0,v(a(t,"tok","tokens","total_tokens","totalTokens"))??0),cost:v(a(t,"cost","cost_usd","costUsd","local_cost_usd","localCostUsd")),inputTokens:v(a(t,"input_tokens","inputTokens"))??void 0,outputTokens:v(a(t,"output_tokens","outputTokens"))??void 0,cacheHitRate:K(a(t,"cache_hit_rate","cacheHitRate")),coldStartCount:v(a(t,"cold_start_count","coldStartCount"))??void 0,localTokens:v(a(t,"local_tokens","localTokens"))??void 0,localCost:v(a(t,"local_cost_usd","localCostUsd"))??void 0,totalJobs:v(a(t,"total_jobs","totalJobs"))??void 0}}function Qi(n,t,e){let i=L(a(n,"usage","usage_windows","usageWindows"))||L(a(t,"usage")),r=wt(a(i,"5h","five_hour","fiveHour")),s=wt(a(i,"reset","since_reset","sinceReset")),o=wt(a(t,"usage_5h","usage5h")),l=wt(a(t,"usage_since_reset","usageSinceReset")),c=e.reduce((p,b)=>p+b.tokens,0),g=e.map(p=>p.cost).filter(p=>p!==null),m=g.length?g.reduce((p,b)=>p+b,0):null,h=a(t,"usage_5h","usage5h")!==void 0,d=a(t,"usage_since_reset","usageSinceReset")!==void 0;return{fiveHour:h?o:r.tokens||r.cost!==null?r:{tokens:c,cost:m},sinceReset:d?l:s.tokens||s.cost!==null?s:{tokens:c,cost:m}}}function Zi(n,t,e){let i=e.filter(o=>o.col===1),r=t.find(o=>o.loopHealth==="tripped")??t.find(Z)??t.find(U)??t[0],s=r?`${st(r.vendor)} \xB7 ${r.title}`:"";if(n==="tripped")return{text:`\u25B2 ${Math.max(1,t.filter(l=>l.loopHealth==="tripped"||Z(l)||Tt(l)).length)} \u5F02\u5E38\u7194\u65AD${s?` \xB7 ${r?.title??""}`:""}`,tip:`${s} \u5DF2\u505C\u6B62\uFF0C\u9A8C\u6536\u9879\u672A\u901A\u8FC7\u3002\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002`};if(n==="warn"){let o=Math.max(1,t.filter(c=>U(c)||Se(c)).length),l=r?.idleSec?Jt(r.idleSec):"";return{text:`\u25B2 ${o} \u5361\u987F${l?` ${l}`:""}${r?` \xB7 ${r.title}`:""}`,tip:r?`${s} \u5DF2 ${l||"\u4E00\u6BB5\u65F6\u95F4"} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u3002`:"\u6709\u4EFB\u52A1\u9700\u8981\u5173\u6CE8\u3002"}}if(n==="running"){let o=t.filter(it).length||i.length,l=i.filter(c=>c.tone==="run"||c.tone==="verify").slice(0,2).map(c=>c.title.split(" \xB7 ").slice(1).join(" \xB7 ")||c.title);return{text:`${o} \u5E76\u884C\u4E2D${l.length?` \xB7 ${l.join("\u3001")}`:""}`,tip:`\u6B63\u5728\u6267\u884C ${o} \u4E2A\u8282\u70B9\uFF1B\u5B8C\u6210\u540E\u4F1A\u81EA\u52A8\u6C47\u603B\u95E8\u7981\u4E0E\u5BA1\u67E5\u7ED3\u679C\u3002`}}return n==="done"?{text:`\u2713 \u672C\u8F6E ${t.filter(ot).length||i.length} \u9879\u5DF2\u9A8C\u6536\u901A\u8FC7`,tip:"\u5168\u90E8\u8282\u70B9\u5B8C\u6210\u5E76\u901A\u8FC7\u9A8C\u6536\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002"}:{text:"\u25C7 GeminIron \u5C31\u7EEA",tip:"\u63D0\u51FA\u9700\u6C42\u540E\u4F1A\u6309\u5F53\u524D\u7C92\u5EA6\u81EA\u52A8\u62C6\u89E3\u5E76\u6D3E\u53D1\u6267\u884C\u5668\u3002"}}function tn(n){let t=n.find(i=>i.loopHealth==="tripped")??n.find(Z)??n.find(Tt);if(t){let i=t.loopHealth==="tripped"?"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u6267\u884C":Tt(t)?"\u9A8C\u6536\u672A\u901A\u8FC7\uFF0C\u9700\u8981\u4F60\u786E\u8BA4\u4E0B\u4E00\u6B65":"\u6267\u884C\u5931\u8D25\u6216\u9A8C\u6536\u672A\u901A\u8FC7";return{jobId:t.id,danger:!0,title:t.title,text:`${st(t.vendor)}\uFF08${t.title}\uFF09${i}\uFF1B\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002`}}let e=n.find(U);if(e){let i=e.idleSec>0?`${Jt(e.idleSec)} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA`:"\u54CD\u5E94\u660E\u663E\u53D8\u6162";return{jobId:e.id,danger:!1,title:e.title,text:`${st(e.vendor)}\uFF08${e.title}\uFF09\u5DF2 ${i}\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u786E\u8BA4\u662F\u5426\u5361\u4F4F\u3002`}}return null}function en(n,t){let e=L(a(n,"hotspot")),i=C(a(e,"job_id","jobId"));if(!i)return tn(t);let r=C(a(e,"title"),t.find(o=>o.id===i)?.title,i),s=R(a(e,"severity")).toLowerCase();return{jobId:i,danger:s==="critical"||s==="danger",title:r,text:C(a(e,"message","text","detail"))}}function nn(n,t){let e=t.filter(s=>s.col===1);if(e.length===0)return"\u672C\u8F6E\u6682\u65E0\u6D3B\u8DC3\u8282\u70B9 \xB7 \u968F\u65F6\u5F85\u547D";let i=e.filter(s=>s.tone==="pass").length,r=e.filter(s=>Fi.has(s.tone)).length;return n==="done"?`\u672C\u8F6E ${e.length} \u4E2A\u8282\u70B9 \xB7 \u5168\u90E8\u9A8C\u6536\u901A\u8FC7`:n==="tripped"?`\u672C\u8F6E ${e.length} \u4E2A\u8282\u70B9 \xB7 ${e.length-i} \u4E2A\u9700\u8981\u5904\u7406`:`\u672C\u8F6E\u8FDB\u5EA6\uFF1A${i}/${e.length} \u5DF2\u901A\u8FC7${r?` \xB7 ${r} \u5E76\u884C\u4E2D`:""}`}function Kt(n){let t=L(n),e=L(a(t,"dashboard_state","dashboardState","dashboard","state","data")),i=Object.keys(e).length?{...e,...t}:t,r=D(a(i,"jobs","tasks","workers")).map(Pi).filter(x=>x!==null),s=C(a(i,"focus_batch_id","focusBatchId"),a(L(a(i,"topology")),"batch_id","batchId"));for(let x of r)x.batchId||(x.batchId=s);let o=L(a(i,"priority_state","priorityState")),c=qt(a(i,"priority_state","priorityState"))??qt(a(o,"lifecycle","state","tone","level"))??qt(a(i,"lifecycle","status"))??Ai(r),g=L(a(i,"topology","topology_state","topologyState")),m=Di(g.nodes,r),h=Ii(r,c),d=m.length>0?m:h.nodes,p=D(g.edges).length?D(g.edges).map(x=>{let _=L(x),H=C(a(_,"from","source","source_id","sourceId")),O=C(a(_,"to","target","target_id","targetId"));if(!H||!O)return null;let $=R(a(_,"tone","state")).toLowerCase(),N=$==="pass"||$==="run"||$==="warn"||$==="fail"||$==="queued"||$==="verify"?$:d.find(A=>A.id===O)?.tone??"queued";return{from:H,to:O,tone:N}}).filter(x=>x!==null):m.length>0?Bi(d):h.edges,b=a(i,"pulse","priority_pulse","priorityPulse"),f=L(b),u=Zi(c,r,d),k=C(typeof b=="string"?b:void 0,a(f,"text","label","title"),u.text),w=C(a(f,"tip","detail","hint"),u.tip),y=L(a(i,"context","context_breakdown","contextBreakdown")),S=Yi(y,i,r),M=Xi(i,r,S),E=L(a(i,"active_project","activeProject","project")),T=C(a(E,"project_name","projectName"),a(i,"project_name","projectName"))||"\u5F53\u524D\u9879\u76EE";return{lifecycle:c,pulseText:k,pulseTip:w,granularity:_i(a(i,"delegation_granularity","delegationGranularity","granularity")),projectName:T,progress:C(a(i,"progress"),nn(c,d)),nodes:d,edges:p,hotspot:en(f,r),context:S,ledger:M,usage:Qi(i,y,r),degraded:G(a(i,"degraded","offline"))}}var Cn=Te.map(n=>({key:n.key,label:n.label}));var _e=`/* ============================================================
   GeminIron Cockpit \xB7 shared styles for the drawer and embedded modes.
   Host Antigravity theme tokens come from public CSS custom properties
   (\`--color-background-*\`, \`--color-text-*\`, \u2026) with obsidian/light fallbacks.
   Nothing here prefixes a global selector, so it is Shadow-DOM safe and
   inlined verbatim into \`dist/ui/cockpit-widget.js\`.
   ============================================================ */

.gi-cockpit {
  --gi-canvas: var(--color-background-primary, #0c0c0f);
  --gi-pill: var(--color-background-secondary, #141417);
  --gi-pill-hover: var(--color-background-tertiary, #1a1a1f);
  --gi-surface-raised: var(--color-background-secondary, #121215);
  --gi-surface-overlay: var(--color-background-elevated, #0d0d10);
  --gi-surface-control: var(--color-background-tertiary, #17171b);
  --gi-border: var(--color-border-primary, rgba(255, 255, 255, 0.08));
  --gi-border-strong: var(--color-border-secondary, rgba(255, 255, 255, 0.16));
  --gi-dot: color-mix(in srgb, var(--color-text-primary, #ffffff) 5%, transparent);
  --gi-ink: var(--color-text-primary, #ededf0);
  --gi-ink-soft: var(--color-text-secondary, #a3a3ad);
  --gi-ink-faint: var(--color-text-tertiary, #6b6b76);
  --gi-line: var(--color-border-secondary, rgba(255, 255, 255, 0.07));
  --gi-reserve: color-mix(in srgb, var(--color-text-primary, #ffffff) 11%, transparent);
  --gi-accent: #7c6bff;
  --gi-amber: #f59e0b;
  --gi-crimson: #ef4444;
  --gi-emerald: #10a37f;
  --gi-terracotta: #d97757;
  --gi-sky: #38bdf8;
  --gi-g1: #2979ff;
  --gi-g2: #ff3b30;
  --gi-g3: #ffd400;
  --gi-g4: #1ed760;
  --gi-mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  --gi-font: ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Noto Sans SC", sans-serif;
  --gi-ease: cubic-bezier(0.22, 0.61, 0.24, 1);
  --gi-shadow-drawer: 0 -18px 46px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--gi-border-strong);
  --gi-shadow-pop: 0 14px 34px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--gi-border-strong);

  color: var(--gi-ink);
  font-family: var(--gi-font);
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}

.gi-cockpit[data-theme="light"],
.gi-cockpit .gi-light {
  color-scheme: light;
}

@media (prefers-color-scheme: light) {
  .gi-cockpit:not([data-theme="dark"]) {
    --gi-canvas: var(--color-background-primary, #ffffff);
    --gi-pill: var(--color-background-secondary, #f3f3f6);
    --gi-pill-hover: var(--color-background-tertiary, #eaeaf0);
    --gi-surface-raised: var(--color-background-secondary, #f7f7fa);
    --gi-surface-overlay: var(--color-background-elevated, #ffffff);
    --gi-surface-control: var(--color-background-tertiary, #eeeef3);
    --gi-border: var(--color-border-primary, rgba(20, 20, 28, 0.1));
    --gi-border-strong: var(--color-border-secondary, rgba(20, 20, 28, 0.18));
    --gi-dot: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 5%, transparent);
    --gi-ink: var(--color-text-primary, #1b1b1f);
    --gi-ink-soft: var(--color-text-secondary, #55555f);
    --gi-ink-faint: var(--color-text-tertiary, #85858f);
    --gi-line: var(--color-border-secondary, rgba(20, 20, 28, 0.08));
    --gi-reserve: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 13%, transparent);
    --gi-shadow-drawer: 0 -14px 36px rgba(15, 15, 25, 0.13), 0 0 0 1px var(--gi-border-strong);
    --gi-shadow-pop: 0 12px 30px rgba(15, 15, 25, 0.16), 0 0 0 1px var(--gi-border-strong);
  }
}

.gi-cockpit *,
.gi-cockpit *::before,
.gi-cockpit *::after {
  box-sizing: border-box;
}

.gi-cockpit [hidden] {
  display: none !important;
}

.gi-cockpit button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: none;
  border: 0;
  padding: 0;
}

.gi-cockpit code,
.gi-cockpit .mono {
  font-family: var(--gi-mono);
  font-variant-numeric: tabular-nums;
}

/* ---------------------------------------------------------- *
 * L1 capsule bar \xB7 fixed 30px
 * ---------------------------------------------------------- */

.gi-dock {
  position: relative;
}

.gi-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 30px;
  user-select: none;
}

.gi-bar.is-embedded {
  height: 34px;
  padding: 0 2px;
}

.gi-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-group.right {
  flex: none;
}

.gi-pill {
  height: 26px;
  min-width: 0;
  padding: 0 9px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: background 140ms var(--gi-ease), border-color 140ms var(--gi-ease), color 140ms var(--gi-ease), opacity 160ms var(--gi-ease);
}

/* The embedded panel sits on a slightly lighter host surface; keep the pill
   outline opaque enough to stay crisp at 1x instead of dissolving into it. */
.gi-cockpit.is-embedded .gi-pill {
  border-color: color-mix(in srgb, var(--gi-ink) 16%, transparent);
  background: color-mix(in srgb, var(--gi-pill) 88%, var(--gi-surface-raised));
}

.gi-pill:hover {
  background: var(--gi-pill-hover);
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-pill.is-open {
  background: var(--gi-surface-control);
  border-color: color-mix(in srgb, var(--gi-accent) 55%, transparent);
  color: var(--gi-ink);
}

.gi-pulse {
  max-width: 320px;
}

.gi-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-pulse.is-done {
  border-color: color-mix(in srgb, var(--gi-emerald) 40%, transparent);
  background: color-mix(in srgb, var(--gi-emerald) 9%, var(--gi-pill));
  color: var(--gi-emerald);
}

.gi-pulse.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 45%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 10%, var(--gi-pill));
  color: var(--gi-amber);
}

.gi-pulse.is-tripped {
  border-color: color-mix(in srgb, var(--gi-crimson) 48%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 9%, var(--gi-pill));
  color: var(--gi-crimson);
}

.gi-pulse.is-idle {
  opacity: 0.64;
}

.gi-pulse.is-idle:hover {
  opacity: 1;
}

.gi-orb-16 {
  display: block;
  width: 16px;
  height: 16px;
  flex: none;
}

.gi-center {
  max-width: 300px;
  overflow: hidden;
}

.gi-center.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 40%, transparent);
  color: var(--gi-amber);
}

.gi-center.is-bad {
  border-color: color-mix(in srgb, var(--gi-crimson) 40%, transparent);
  color: var(--gi-crimson);
}

.gi-mini-gauge {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  width: 38px;
  height: 6px;
  flex: none;
}

.gi-mini-gauge i {
  display: block;
  width: 3px;
  height: 6px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--gi-ink) 12%, transparent);
  transition: background 180ms var(--gi-ease);
}

.gi-mini-gauge i.on {
  background: var(--gi-emerald);
}

.gi-mini-gauge i.on.warn {
  background: var(--gi-amber);
}

.gi-mini-gauge i.on.bad {
  background: var(--gi-crimson);
}

.gi-sep {
  opacity: 0.4;
}

.gi-narrow-cache {
  display: none;
}

.gi-cache-dot {
  width: 5px;
  height: 5px;
  flex: none;
  border-radius: 50%;
  background: var(--gi-crimson);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--gi-crimson) 22%, transparent);
  cursor: pointer;
}

.gi-ttl-chip {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, var(--gi-amber) 38%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-amber) 10%, transparent);
  color: var(--gi-amber);
  font-size: 10px;
  white-space: nowrap;
  animation: gi-ttl-pulse 3.2s var(--gi-ease) infinite;
}

.gi-ttl-chip.is-dead {
  border-color: color-mix(in srgb, var(--gi-crimson) 42%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 10%, transparent);
  color: var(--gi-crimson);
  animation: none;
}

.gi-quick {
  height: 26px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 550;
  white-space: nowrap;
  flex: none;
}

.gi-quick.is-compact {
  border-color: color-mix(in srgb, var(--gi-amber) 44%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 11%, transparent);
  color: var(--gi-amber);
}

.gi-quick.is-takeover {
  border-color: color-mix(in srgb, var(--gi-crimson) 44%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 10%, transparent);
  color: var(--gi-crimson);
}

.gi-icon-btn {
  width: 26px;
  height: 26px;
  flex: none;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  transition: background 140ms var(--gi-ease), border-color 140ms var(--gi-ease), color 140ms var(--gi-ease);
}

.gi-icon-btn:hover,
.gi-icon-btn.is-open {
  background: var(--gi-pill-hover);
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-gran-wrap {
  position: relative;
}

.gi-gran-short {
  display: none;
}

.gi-gran-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6px);
  z-index: 35;
  width: 224px;
  padding: 4px;
  border-radius: 10px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-pop);
  display: flex;
  flex-direction: column;
  gap: 2px;
  animation: gi-rise 140ms var(--gi-ease);
}

.gi-gran-opt {
  padding: 6px 8px;
  border-radius: 7px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.gi-gran-opt:hover {
  background: var(--gi-pill-hover);
}

.gi-gran-opt.is-selected {
  background: color-mix(in srgb, var(--gi-accent) 14%, transparent);
}

.gi-gran-opt strong {
  font-size: 11.5px;
  font-weight: 550;
  color: var(--gi-ink);
}

.gi-gran-opt span {
  font-size: 10px;
  color: var(--gi-ink-faint);
  line-height: 1.4;
}

/* 1px flowing hairline while running */
.gi-bar.is-flowing::after {
  position: absolute;
  right: 6%;
  bottom: -1px;
  left: 6%;
  height: 1px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--gi-emerald) 65%, transparent), color-mix(in srgb, var(--gi-accent) 45%, transparent), transparent);
  background-repeat: no-repeat;
  background-size: 46% 100%;
  content: "";
  animation: gi-hair-flow 3.6s linear infinite;
  pointer-events: none;
}

/* one-shot V8-1 four-color gleam when a batch reaches \`done\` */
.gi-bar.is-gleam .gi-pulse::before {
  position: absolute;
  inset: -1px;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(115deg, var(--gi-g1), var(--gi-g2), var(--gi-g3), var(--gi-g4), var(--gi-g1));
  background-size: 320% 100%;
  content: "";
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
  animation: gi-gleam 0.45s var(--gi-ease) 1 forwards;
  pointer-events: none;
}

.gi-pulse {
  position: relative;
}

/* ---------------------------------------------------------- *
 * L2 drawer (standalone)
 * ---------------------------------------------------------- */

.gi-drawer {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  max-height: min(420px, 50vh);
  border-radius: 14px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-drawer);
  overflow: hidden;
  transform-origin: bottom center;
  animation: gi-rise 170ms var(--gi-ease);
  color: var(--gi-ink);
}

.gi-drawer-head,
.gi-tabs {
  display: flex;
  align-items: center;
  gap: 3px;
}

.gi-drawer-head {
  position: relative;
  flex: none;
  height: 40px;
  padding: 0 12px;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid var(--gi-line);
  background: color-mix(in srgb, var(--gi-pill) 45%, var(--gi-surface-overlay));
}

.gi-tab {
  height: 26px;
  padding: 0 9px;
  border-radius: 7px;
  color: var(--gi-ink-faint);
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  transition: all 140ms var(--gi-ease);
}

.gi-tab:hover {
  color: var(--gi-ink-soft);
}

.gi-tab.is-active {
  background: var(--gi-surface-control);
  color: var(--gi-ink);
  box-shadow: 0 0 0 1px var(--gi-border);
}

.gi-head-right {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  color: var(--gi-ink-faint);
  font-size: 10.5px;
}

.gi-scope {
  white-space: nowrap;
}

.gi-close,
.gi-gear {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gi-ink-soft);
  font-size: 15px;
}

.gi-gear {
  font-size: 12px;
}

.gi-close:hover,
.gi-gear:hover,
.gi-gear.is-open {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

.gi-drawer-body,
.gi-inline-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  scrollbar-width: thin;
}

.gi-drawer-foot,
.gi-inline-foot {
  flex: none;
  padding: 8px 12px;
  border-top: 1px solid var(--gi-line);
  background: color-mix(in srgb, var(--gi-pill) 34%, var(--gi-surface-overlay));
}

.gi-drawer-foot { font-size: 10px; color: var(--gi-ink-faint); }

/* ---------------------------------------------------------- *
 * Embedded: the side panel docks the same cockpit inline
 * ---------------------------------------------------------- */

.gi-cockpit.is-embedded {
  display: block;
  border: 0;
}

.gi-embedded-shell {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--gi-line);
  border-radius: 12px;
  background: color-mix(in srgb, var(--gi-surface-raised) 82%, transparent);
  overflow: hidden;
}

.gi-cockpit.is-embedded .gi-tabs {
  flex: none;
  padding: 4px 8px 0;
  border-bottom: 1px solid var(--gi-line);
}

.gi-cockpit.is-embedded .gi-inline-body {
  max-height: 520px;
  padding: 8px 10px 10px;
}

.gi-cockpit.is-embedded .gi-inline-body:empty {
  display: none;
}

.gi-cockpit.is-embedded .gi-inline-foot:empty {
  display: none;
}

.gi-cockpit.is-embedded .gi-tab.is-active {
  background: color-mix(in srgb, var(--gi-accent) 12%, transparent);
  color: var(--gi-ink);
  box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--gi-accent) 55%, transparent);
}

.gi-cockpit.is-embedded .gi-gear {
  margin-left: auto;
}

/* When the host shows the full node list, collapse the cockpit body away. */
.gi-cockpit.is-embedded-nodes .gi-inline-body,
.gi-cockpit.is-embedded-nodes .gi-inline-foot {
  display: none;
}

/* Quick settings popover */
.gi-settings {
  position: absolute;
  top: 38px;
  right: 8px;
  z-index: 45;
  width: 260px;
  padding: 10px;
  border-radius: 11px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-pop);
  display: flex;
  flex-direction: column;
  gap: 9px;
  animation: gi-rise 130ms var(--gi-ease);
}

.gi-cockpit.is-embedded .gi-settings {
  position: relative;
  top: auto;
  right: auto;
  width: auto;
  margin: 0 10px 10px;
  box-shadow: 0 0 0 1px var(--gi-border);
}

.gi-settings-title {
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--gi-ink-faint);
}

.gi-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.gi-settings-row.col {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.gi-settings-row strong {
  display: block;
  font-size: 11.5px;
  font-weight: 550;
  color: var(--gi-ink);
}

.gi-settings-row span {
  display: block;
  font-size: 10px;
  color: var(--gi-ink-faint);
  line-height: 1.35;
}

.gi-settings-hr {
  height: 1px;
  background: var(--gi-line);
  margin: 1px 0;
}

.gi-switch {
  position: relative;
  width: 32px;
  height: 18px;
  flex: none;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-surface-control);
  transition: background 160ms var(--gi-ease), border-color 160ms var(--gi-ease);
}

.gi-switch > span {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--gi-ink-faint);
  transition: left 160ms var(--gi-ease), background 160ms var(--gi-ease);
}

.gi-switch.is-on {
  border-color: color-mix(in srgb, var(--gi-accent) 50%, transparent);
  background: color-mix(in srgb, var(--gi-accent) 35%, transparent);
}

.gi-switch.is-on > span {
  left: 16px;
  background: var(--gi-ink);
}

.gi-seg-mini {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border: 1px solid var(--gi-border);
  border-radius: 7px;
  background: var(--gi-pill);
}

.gi-seg-mini button {
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  color: var(--gi-ink-soft);
  font-size: 10px;
  white-space: nowrap;
}

.gi-seg-mini button.is-active {
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  box-shadow: 0 0 0 1px var(--gi-border);
}

/* ---------------------------------------------------------- *
 * Tab 1 \xB7 mini orb topology
 * ---------------------------------------------------------- */

.gi-topo {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-topo-canvas {
  position: relative;
  flex: none;
  height: 208px;
  border: 1px solid var(--gi-line);
  border-radius: 11px;
  background-color: color-mix(in srgb, var(--gi-canvas) 42%, var(--gi-surface-raised));
  background-image: radial-gradient(circle, var(--gi-dot) 0.7px, transparent 1px);
  background-size: 14px 14px;
  overflow: hidden;
  outline: none;
}

.gi-topo-canvas.is-idle {
  height: 216px;
}

.gi-topo-canvas:focus-visible {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 55%, transparent);
}

.gi-cockpit.is-embedded .gi-topo-canvas {
  height: 196px;
}

.gi-topo-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.gi-edge {
  fill: none;
  stroke-width: 1.25;
  stroke-linecap: round;
}

.gi-edge.is-run {
  stroke: color-mix(in srgb, var(--gi-accent) 62%, transparent);
}

.gi-edge.is-verify {
  stroke: color-mix(in srgb, var(--gi-accent) 52%, transparent);
}

.gi-edge.is-queued {
  stroke: color-mix(in srgb, var(--gi-ink) 22%, transparent);
  stroke-dasharray: 3 5;
}

.gi-edge.is-pass {
  stroke: color-mix(in srgb, var(--gi-emerald) 48%, transparent);
}

.gi-edge.is-warn {
  stroke: color-mix(in srgb, var(--gi-amber) 48%, transparent);
}

.gi-edge.is-fail {
  stroke: color-mix(in srgb, var(--gi-crimson) 52%, transparent);
}

.gi-edge-flow {
  fill: none;
  stroke: var(--gi-ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-dasharray: 2.5 97.5;
  animation: gi-edge-travel 1.7s linear infinite;
}

.gi-orb-node {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 5px 4px;
  border-radius: 10px;
  outline: none;
  transform: translate(-50%, -50%);
  transition: background 140ms var(--gi-ease), box-shadow 140ms var(--gi-ease);
}

.gi-orb-node:hover {
  background: color-mix(in srgb, var(--gi-ink) 4%, transparent);
}

.gi-orb-node:focus-visible {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 60%, transparent);
}

.gi-orb-node.is-selected {
  background: color-mix(in srgb, var(--gi-accent) 8%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 42%, transparent);
}

.gi-orb-node .orb,
.gi-orb-node .orb-canvas {
  display: block;
  width: var(--orb-size, 32px);
  height: var(--orb-size, 32px);
}

/* The L1 pulse orb is 16px regardless of the node-orb defaults. */
.gi-orb-16.orb,
canvas.gi-orb-16 {
  width: 16px;
  height: 16px;
}

.gi-orb-name {
  color: var(--gi-ink);
  font-size: 10.5px;
  font-weight: 550;
  line-height: 1.2;
  white-space: nowrap;
}

.gi-orb-node.is-quiet .gi-orb-name {
  color: var(--gi-ink-soft);
  font-weight: 500;
}

.gi-orb-cap {
  font-size: 9px;
  line-height: 1.2;
  white-space: nowrap;
  color: var(--gi-ink-faint);
}

.gi-orb-cap.is-run { color: var(--gi-sky); }
.gi-orb-cap.is-pass { color: var(--gi-emerald); }
.gi-orb-cap.is-warn { color: var(--gi-amber); }
.gi-orb-cap.is-fail { color: var(--gi-crimson); }
.gi-orb-cap.is-verify { color: var(--gi-accent); }

.gi-cockpit.is-embedded .gi-orb-cap {
  display: none;
}

.gi-topo-canvas.is-narrow .gi-orb-cap {
  display: none;
}

.gi-pill.is-run { color: var(--gi-sky); border-color: color-mix(in srgb, var(--gi-sky) 34%, transparent); background: color-mix(in srgb, var(--gi-sky) 8%, transparent); }
.gi-pill.is-pass { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 34%, transparent); background: color-mix(in srgb, var(--gi-emerald) 8%, transparent); }
.gi-pill.is-warn { color: var(--gi-amber); border-color: color-mix(in srgb, var(--gi-amber) 36%, transparent); background: color-mix(in srgb, var(--gi-amber) 8%, transparent); }
.gi-pill.is-fail { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 38%, transparent); background: color-mix(in srgb, var(--gi-crimson) 8%, transparent); }
.gi-pill.is-verify { color: var(--gi-accent); border-color: color-mix(in srgb, var(--gi-accent) 36%, transparent); background: color-mix(in srgb, var(--gi-accent) 9%, transparent); }

.gi-topo-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  color: var(--gi-ink-faint);
}

.gi-drawer-foot.gi-topo-footer,
.gi-inline-foot.gi-topo-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  color: var(--gi-ink-faint);
}

/* node card */
.gi-topo-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 10px 9px;
  border: 1px solid var(--gi-border);
  border-radius: 10px;
  background: var(--gi-surface-raised);
  animation: gi-rise 130ms var(--gi-ease);
}

.gi-node-card-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-node-card-title {
  min-width: 0;
  overflow: hidden;
  color: var(--gi-ink);
  font-size: 11.5px;
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-node-card-sub {
  color: var(--gi-ink-faint);
  font-size: 9.5px;
  white-space: nowrap;
}

.gi-node-card-close {
  width: 20px;
  height: 20px;
  margin-left: auto;
  flex: none;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gi-ink-faint);
  font-size: 13px;
}

.gi-node-card-close:hover {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

.gi-node-gate-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.gi-node-note {
  color: var(--gi-ink-soft);
  font-size: 10px;
  line-height: 1.45;
}

.gi-node-note.is-pass { color: var(--gi-emerald); }
.gi-node-note.is-warn { color: var(--gi-amber); }
.gi-node-note.is-fail { color: var(--gi-crimson); }

.gi-node-files {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.gi-node-files:empty {
  display: none;
}

.gi-node-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.gi-node-hint {
  margin-left: auto;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
  white-space: nowrap;
}

.gi-gate-pill {
  height: 19px;
  flex: none;
  padding: 0 7px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: 10px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.gi-gate-pill.is-pass { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 35%, transparent); background: color-mix(in srgb, var(--gi-emerald) 9%, transparent); }
.gi-gate-pill.is-fail { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 38%, transparent); background: color-mix(in srgb, var(--gi-crimson) 9%, transparent); }
.gi-gate-pill.is-warn { color: var(--gi-amber); border-color: color-mix(in srgb, var(--gi-amber) 38%, transparent); background: color-mix(in srgb, var(--gi-amber) 9%, transparent); }
.gi-gate-pill.is-pending,
.gi-gate-pill.is-missing { color: var(--gi-ink-faint); }

.gi-cockpit.is-embedded .gi-gate-pill,
.gi-cockpit.is-embedded .gi-review,
.gi-cockpit.is-embedded .gi-file-chip {
  border-color: color-mix(in srgb, var(--gi-ink) 14%, transparent);
}

.gi-review {
  height: 19px;
  padding: 0 7px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  color: var(--gi-ink-faint);
  font-size: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-review.is-approved { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 34%, transparent); background: color-mix(in srgb, var(--gi-emerald) 8%, transparent); }
.gi-review.is-rejected { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 36%, transparent); background: color-mix(in srgb, var(--gi-crimson) 8%, transparent); }

.gi-file-chip {
  height: 21px;
  max-width: 250px;
  padding: 0 6px;
  border: 1px solid var(--gi-border);
  border-radius: 6px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-family: var(--gi-mono);
  font-size: 10px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: border-color 130ms var(--gi-ease), color 130ms var(--gi-ease);
}

.gi-file-chip:hover {
  border-color: color-mix(in srgb, var(--gi-accent) 55%, transparent);
  color: var(--gi-ink);
}

.gi-file-chip.is-outside {
  border-color: color-mix(in srgb, var(--gi-amber) 48%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 8%, transparent);
  color: var(--gi-amber);
}

.gi-fpath {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-add { color: var(--gi-emerald); }
.gi-del { color: var(--gi-crimson); }

.gi-track-tag {
  height: 16px;
  padding: 0 5px;
  flex: none;
  border-radius: 4px;
  font-size: 9px;
  letter-spacing: 0.04em;
  display: inline-flex;
  align-items: center;
}

.gi-track-tag.is-zero {
  border: 1px solid color-mix(in srgb, var(--gi-emerald) 28%, transparent);
  background: color-mix(in srgb, var(--gi-emerald) 9%, transparent);
  color: var(--gi-emerald);
}

.gi-track-tag.is-brain {
  border: 1px solid color-mix(in srgb, var(--gi-accent) 30%, transparent);
  background: color-mix(in srgb, var(--gi-accent) 10%, transparent);
  color: var(--gi-accent);
}

.gi-btn {
  height: 23px;
  padding: 0 8px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 6px;
  background: var(--gi-surface-control);
  color: var(--gi-ink);
  font-size: 10.5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  transition: background 130ms var(--gi-ease), border-color 130ms var(--gi-ease);
}

.gi-btn:hover {
  background: var(--gi-pill-hover);
}

.gi-btn.is-armed {
  border-color: color-mix(in srgb, var(--gi-crimson) 60%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 16%, transparent);
  color: var(--gi-crimson);
}

.gi-btn.quiet {
  border-color: transparent;
  background: transparent;
  color: var(--gi-ink-soft);
}

.gi-btn.quiet:hover {
  background: var(--gi-pill);
  color: var(--gi-ink);
}

.gi-log-tail {
  margin: 0;
  max-height: 132px;
  padding: 7px 9px;
  border: 1px solid var(--gi-line);
  border-radius: 7px;
  background: var(--gi-canvas);
  color: var(--gi-ink-soft);
  font-family: var(--gi-mono);
  font-size: 10px;
  line-height: 1.55;
  overflow: auto;
  white-space: pre-wrap;
}

/* ---------------------------------------------------------- *
 * Tab 2 \xB7 context & savings ledger
 * ---------------------------------------------------------- */

.gi-ledger {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-ctx-meter,
.gi-spark,
.gi-ledger-card {
  border: 1px solid var(--gi-line);
  border-radius: 10px;
  background: var(--gi-surface-raised);
}

.gi-ctx-meter {
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-ctx-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: 11px;
}

.gi-ctx-head strong {
  color: var(--gi-ink);
  font-size: 11.5px;
  font-weight: 550;
}

.gi-ctx-stack {
  height: 10px;
  display: flex;
  gap: 1px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-ink) 7%, transparent);
}

.gi-ctx-seg {
  height: 100%;
  min-width: 2px;
  cursor: help;
  transition: filter 140ms var(--gi-ease);
}

.gi-ctx-seg:hover {
  filter: brightness(1.35);
}

.gi-ctx-seg.is-reserve,
.gi-ctx-legend .is-reserve {
  background: repeating-linear-gradient(135deg, var(--gi-reserve) 0 3px, transparent 3px 6px);
}

.gi-ctx-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 10px;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
}

.gi-ctx-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-ctx-legend i {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 2px;
}

.gi-ctx-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: 10px;
}

.gi-ctx-sub .warn { color: var(--gi-amber); }
.gi-ctx-sub .bad { color: var(--gi-crimson); }

.gi-ttl-live {
  color: var(--gi-amber);
  font-family: var(--gi-mono);
}

.gi-ttl-live.is-dead {
  color: var(--gi-crimson);
}

.gi-spark {
  padding: 8px 11px 9px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-spark-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: 10px;
}

.gi-spark-head strong {
  color: var(--gi-ink);
  font-size: 11px;
  font-weight: 550;
}

.gi-spark-wrap {
  position: relative;
  height: 32px;
}

.gi-spark-bars {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-end;
  gap: 3px;
}

.gi-spark-bar {
  flex: 1;
  min-width: 0;
  border-radius: 2px 2px 0 0;
  cursor: help;
  transition: filter 130ms var(--gi-ease);
}

.gi-spark-bar:hover {
  filter: brightness(1.3);
}

.gi-spark-bar.is-hi { background: color-mix(in srgb, var(--gi-emerald) 78%, transparent); }
.gi-spark-bar.is-mid { background: color-mix(in srgb, var(--gi-amber) 72%, transparent); }
.gi-spark-bar.is-bad { background: color-mix(in srgb, var(--gi-crimson) 82%, transparent); }

.gi-spark-divider {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 0;
  border-left: 1px dashed color-mix(in srgb, var(--gi-ink) 28%, transparent);
  pointer-events: none;
}

.gi-spark-divider::after {
  position: absolute;
  top: -9px;
  left: 3px;
  color: var(--gi-ink-faint);
  content: "/compact";
  font-size: 8px;
  white-space: nowrap;
}

.gi-spark-legend {
  display: flex;
  gap: 10px;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
}

.gi-spark-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-spark-legend i {
  width: 6px;
  height: 6px;
  border-radius: 1px;
}

.gi-spark-legend i.is-divider {
  width: 0;
  height: 0;
}

.gi-spark-empty {
  padding: 6px 0;
  color: var(--gi-ink-faint);
  font-size: 10px;
}

.gi-savings {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.gi-ledger-card {
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gi-ledger-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
}

.gi-ledger-value {
  color: var(--gi-ink);
  font-family: var(--gi-mono);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.gi-ledger-sub {
  color: var(--gi-ink-soft);
  font-size: 9.5px;
  line-height: 1.35;
}

.gi-callout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--gi-emerald) 30%, transparent);
  border-radius: 9px;
  background: color-mix(in srgb, var(--gi-emerald) 7%, transparent);
  font-size: 11px;
  line-height: 1.45;
}

.gi-callout.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 38%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 8%, transparent);
}

.gi-callout-actions {
  display: flex;
  flex: none;
  gap: 5px;
}

.gi-usage-foot {
  display: flex;
  align-items: center;
  gap: 8px;
}

.gi-usage-num {
  color: var(--gi-ink-soft);
  font-size: 10px;
  white-space: nowrap;
}

.gi-link {
  margin-left: auto;
  color: var(--gi-ink-soft);
  font-size: 10px;
  white-space: nowrap;
}

.gi-link:hover {
  color: var(--gi-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.gi-tip {
  position: fixed;
  z-index: 9999;
  max-width: 300px;
  padding: 5px 8px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 7px;
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  font-size: 10.5px;
  line-height: 1.4;
  box-shadow: var(--gi-shadow-pop);
  pointer-events: none;
  animation: gi-rise 110ms var(--gi-ease);
}

.gi-toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 90;
  max-width: 420px;
  padding: 8px 12px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 9px;
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  font-size: 11.5px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);
  animation: gi-rise 150ms var(--gi-ease);
}

.gi-cockpit.is-embedded .gi-toast {
  position: sticky;
  right: auto;
  bottom: 0;
  margin: 0 10px 8px;
}

/* ---------------------------------------------------------- *
 * Narrow (<560px)
 * ---------------------------------------------------------- */

.gi-cockpit.is-narrow .gi-gran-short { display: inline; }
.gi-cockpit.is-narrow [data-gran-full] { display: none; }
.gi-cockpit.is-narrow .gi-mini-gauge { display: none; }
.gi-cockpit.is-narrow .gi-wide { display: none; }
.gi-cockpit.is-narrow .gi-narrow-cache { display: inline; }
.gi-cockpit.is-narrow .gi-pulse { max-width: 190px; }
.gi-cockpit.is-narrow .gi-center { max-width: 170px; }
.gi-cockpit.is-narrow .gi-orb-cap { display: none; }
.gi-cockpit.is-narrow .gi-scope { display: none; }
.gi-cockpit.is-narrow .gi-spark-legend { flex-wrap: wrap; gap: 4px 10px; }

@media (max-width: 560px) {
  .gi-cockpit .gi-gran-short { display: inline; }
  .gi-cockpit [data-gran-full] { display: none; }
  .gi-cockpit .gi-mini-gauge { display: none; }
  .gi-cockpit .gi-wide { display: none; }
  .gi-cockpit .gi-narrow-cache { display: inline; }
  .gi-cockpit .gi-orb-cap { display: none; }
  .gi-cockpit .gi-scope { display: none; }
}

/* ---------------------------------------------------------- *
 * Keyframes
 * ---------------------------------------------------------- */

@keyframes gi-rise {
  from { opacity: 0; transform: translateY(8px) scale(0.992); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes gi-edge-travel {
  from { stroke-dashoffset: 100; }
  to { stroke-dashoffset: 0; }
}

@keyframes gi-hair-flow {
  from { background-position: -60% 0; }
  to { background-position: 160% 0; }
}

@keyframes gi-gleam {
  0% { background-position: 100% 0; opacity: 1; }
  75% { opacity: 0.85; }
  100% { background-position: 0 0; opacity: 0; }
}

@keyframes gi-ttl-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.68; }
}

@media (prefers-reduced-motion: reduce) {
  .gi-cockpit *,
  .gi-cockpit *::before,
  .gi-cockpit *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}

/* Idle state: a single serene brain orb centered in the canvas. */
.gi-topo-idle {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.gi-orb-node.is-static {
  position: static;
  transform: none;
  pointer-events: auto;
}

.gi-cockpit.is-embedded .gi-inline-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  color: var(--gi-ink-faint);
}

.gi-cockpit.is-embedded .gi-inline-foot:empty {
  display: none;
}

/* Coexist mode: smoothly collapse the duplicate center fuel gauge. */
.gi-bar.is-coexist .gi-center {
  width: 0;
  max-width: 0;
  gap: 0;
  padding-right: 0;
  padding-left: 0;
  border-width: 0;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
}
`;var sn=2500,ht=class{constructor(t,e,i){this.baseUrl=t;this.token=e;this.projectRoot=i}baseUrl;token;projectRoot;async request(t,e={}){let i={Accept:"application/json"};this.token&&(i.Authorization=`Bearer ${this.token}`),e.body&&(i["Content-Type"]="application/json");try{let r=await fetch(`${this.baseUrl.replace(/\/$/,"")}${t}`,{...e,headers:i});return r.ok?await r.json():null}catch{return null}}async fetchState(){let t=new URLSearchParams;this.projectRoot&&t.set("project_root",this.projectRoot),t.set("window","5h");let e=await this.request(`/api/state?${t.toString()}`);return e?Kt(e):null}async setGranularity(t){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"set_granularity",granularity:t})})}async cancelJob(t){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"cancel",job_id:t})})}async getJobDetails(t){let e=await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"get_details",job_id:t,log_tail_lines:12})});if(!e)return null;let i=e.result;if(!i||typeof i!="object"||Array.isArray(i))return null;let r=i,s=r.git&&typeof r.git=="object"?r.git:{},o=s.changed_files??s.changedFiles??r.changed_files,l=Array.isArray(o)?o.map(g=>typeof g=="string"?g:"").filter(Boolean):void 0;return{summary:typeof r.last_message=="string"?r.last_message:typeof r.summary=="string"?r.summary:void 0,stdout_tail:typeof r.stdout_tail=="string"?r.stdout_tail:void 0,stderr_tail:typeof r.stderr_tail=="string"?r.stderr_tail:void 0,changed_files:l}}async updateMonitorSettings(t){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"update_monitor_settings",settings:t})})}async refresh(){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"refresh"})})}};function He(n,t,e={}){return{fetchState:()=>t.fetchState(),setGranularity:i=>t.setGranularity(i),cancelJob:i=>t.cancelJob(i),getJobDetails:i=>t.getJobDetails(i),updateMonitorSettings:i=>t.updateMonitorSettings(i),openFileDiff:t.openFileDiff?i=>t.openFileDiff(i):void 0,prefillOrSendPrompt:async i=>{if(e.onPrefill?.(i),t.prefillOrSendPrompt){await t.prefillOrSendPrompt(i);return}n.dispatchEvent(new CustomEvent("geminiron-prefill",{detail:{text:i},bubbles:!0,composed:!0}))},openFullPanel:i=>{e.onOpenPanel?.(i),t.openFullPanel?.(i)}}}var ft=class extends HTMLElement{static observedAttributes=["api-url","api-token","project-root","theme","coexist","poll-ms"];controller=null;adapter=null;root=null;stylesInjected=!1;connectedCallback(){if(!this.root){let t=this.attachShadow({mode:"open"});if(!this.stylesInjected){let i=document.createElement("style");i.textContent=_e,t.appendChild(i),this.stylesInjected=!0}let e=document.createElement("div");e.className="gi-cockpit is-drawer",e.setAttribute("data-theme",this.getAttribute("theme")??"auto"),t.appendChild(e),this.root=e}this.applyTheme(),this.adapter||(this.adapter=this.buildHttpAdapter()),this.mount()}disconnectedCallback(){this.controller?.dispose(),this.controller=null}attributeChangedCallback(t){t==="theme"&&this.applyTheme(),t==="poll-ms"&&this.isConnected&&(this.controller?.dispose(),this.controller=null,this.mount())}setAdapter(t){this.adapter=t,this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}refresh(){this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}applyTheme(){if(!this.root)return;let t=this.getAttribute("theme")??"auto";this.root.setAttribute("data-theme",t),this.style.colorScheme=t==="auto"?"light dark":t}buildHttpAdapter(){let t=this.getAttribute("api-url");if(!t)return{fetchState:async()=>null,setGranularity:async()=>{},cancelJob:async()=>{},getJobDetails:async()=>null,updateMonitorSettings:async()=>{}};let e=new ht(t,this.getAttribute("api-token")??"",this.getAttribute("project-root")??"");return He(this,e)}mount(){if(!this.root||!this.adapter)return;let t=Number(this.getAttribute("poll-ms"))||sn;this.controller=new yt(this.root,{mode:"drawer",adapter:this.adapter,pollMs:t,notify:e=>this.controller?.showToast(e)})}},$e=!1;function Ut(){typeof customElements>"u"||$e||($e=!0,customElements.get("geminiron-cockpit")||customElements.define("geminiron-cockpit",ft))}var on={element:"geminiron-cockpit",GeminIronCockpitElement:ft,HttpCockpitAdapter:ht,register:Ut,normalizeCockpitState:Kt};typeof window<"u"&&(window.GeminIronCockpit=on,Ut());return Ie(an);})();

