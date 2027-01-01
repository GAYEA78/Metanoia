// Petit lanceur de rayons : triangles, BVH. Occlusion et lumière (soleil, ciel, rebonds).
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float lo[3],hi[3];int l,r,a,n;}N;
static float*T;static int nt,nn;static N*B;static int*ix;static float*C;
static int ax_;static int cmp(const void*a,const void*b){float d=C[*(int*)a*3+ax_]-C[*(int*)b*3+ax_];return d<0?-1:d>0;}
static int mk(int a,int n){int m=nn++;N*q=B+m;for(int k=0;k<3;k++){q->lo[k]=1e9;q->hi[k]=-1e9;}for(int i=a;i<a+n;i++)for(int v=0;v<3;v++)for(int k=0;k<3;k++){float x=T[ix[i]*9+v*3+k];if(x<q->lo[k])q->lo[k]=x;if(x>q->hi[k])q->hi[k]=x;}
 q->a=a;q->n=n;q->l=-1;if(n>4){int k=0;float w=0;for(int i=0;i<3;i++)if(q->hi[i]-q->lo[i]>w){w=q->hi[i]-q->lo[i];k=i;}ax_=k;qsort(ix+a,n,4,cmp);int h=n/2;int l=mk(a,h),r=mk(a+h,n-h);B[m].l=l;B[m].r=r;}return m;}
void setup(float*t,int n){T=t;nt=n;ix=malloc(n*4);C=malloc(n*12);B=malloc(sizeof(N)*(2*n+2));nn=0;for(int i=0;i<n;i++){ix[i]=i;for(int k=0;k<3;k++)C[i*3+k]=(t[i*9+k]+t[i*9+3+k]+t[i*9+6+k])/3;}mk(0,n);}
static int hit(const float*o,const float*d,float tm,int any,float*th){float id[3];for(int k=0;k<3;k++)id[k]=1.f/(fabsf(d[k])<1e-9f?1e-9f:d[k]);int st[64],s=0,best=-1;st[s++]=0;while(s){N*q=B+st[--s];float a=0,b=tm;for(int k=0;k<3;k++){float x=(q->lo[k]-o[k])*id[k],y=(q->hi[k]-o[k])*id[k];if(x>y){float z=x;x=y;y=z;}if(x>a)a=x;if(y<b)b=y;}if(a>b)continue;if(q->l>=0){st[s++]=q->l;st[s++]=q->r;continue;}
 for(int i=q->a;i<q->a+q->n;i++){float*p=T+ix[i]*9;float e1[3],e2[3],h[3],u[3],c[3];for(int k=0;k<3;k++){e1[k]=p[3+k]-p[k];e2[k]=p[6+k]-p[k];u[k]=o[k]-p[k];}h[0]=d[1]*e2[2]-d[2]*e2[1];h[1]=d[2]*e2[0]-d[0]*e2[2];h[2]=d[0]*e2[1]-d[1]*e2[0];float det=e1[0]*h[0]+e1[1]*h[1]+e1[2]*h[2];if(fabsf(det)<1e-12f)continue;float f=1/det,U=f*(u[0]*h[0]+u[1]*h[1]+u[2]*h[2]);if(U<0||U>1)continue;c[0]=u[1]*e1[2]-u[2]*e1[1];c[1]=u[2]*e1[0]-u[0]*e1[2];c[2]=u[0]*e1[1]-u[1]*e1[0];float V=f*(d[0]*c[0]+d[1]*c[1]+d[2]*c[2]);if(V<0||U+V>1)continue;float t=f*(e2[0]*c[0]+e2[1]*c[1]+e2[2]*c[2]);if(t>1e-4f&&t<tm){tm=t;best=ix[i];if(any)return best;}}}
 *th=tm;return best;}
static unsigned rs(unsigned*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return*s;}
static float rf(unsigned*s){return(rs(s)>>8)/16777216.f;}
static void cosd(const float*n,float a,float b,float*d){float r=sqrtf(a),p=6.2831853f*b,x=r*cosf(p),y=r*sinf(p),z=sqrtf(1-a);float t[3],u[3];if(fabsf(n[0])>.5f){t[0]=n[2];t[1]=0;t[2]=-n[0];}else{t[0]=0;t[1]=-n[2];t[2]=n[1];}float l=1/sqrtf(t[0]*t[0]+t[1]*t[1]+t[2]*t[2]);for(int k=0;k<3;k++)t[k]*=l;u[0]=n[1]*t[2]-n[2]*t[1];u[1]=n[2]*t[0]-n[0]*t[2];u[2]=n[0]*t[1]-n[1]*t[0];for(int k=0;k<3;k++)d[k]=t[k]*x+u[k]*y+n[k]*z;}
void ao(float*P,float*Nn,int n,int rays,float dist,float bias,float*out){
#pragma omp parallel for schedule(dynamic,64)
 for(int i=0;i<n;i++){unsigned s=i*2654435761u+7u;float o[3],d[3],t;int h=0;for(int k=0;k<3;k++)o[k]=P[i*3+k]+Nn[i*3+k]*bias;for(int j=0;j<rays;j++){cosd(Nn+i*3,(j+rf(&s))/rays,rf(&s),d);h+=hit(o,d,dist,1,&t)>=0;}out[i]=1-(float)h/rays;}}
// alb: couleur par triangle ; sky: fonction simple du zénith ; out: rgb indirect + part du soleil
static float S[3];static void skyc(const float*d,float*c){float h=d[1]<0?0:d[1];float k=powf(h,.55f);c[0]=.95f+(.34f-.95f)*k;c[1]=1.0f+(.58f-1.0f)*k;c[2]=1.05f+(1.05f-1.05f)*k;if(d[1]<-.02f){c[0]=.5f;c[1]=.47f;c[2]=.42f;}}
void bake(float*P,float*Nn,int n,int rays,float*alb,float*sun,float*sunc,int bounces,float*out){for(int k=0;k<3;k++)S[k]=sun[k];
#pragma omp parallel for schedule(dynamic,64)
 for(int i=0;i<n;i++){unsigned s=i*2654435761u+13u;float o[3],d[3],t;float acc[3]={0,0,0};for(int k=0;k<3;k++)o[k]=P[i*3+k]+Nn[i*3+k]*.012f;float nl=Nn[i*3]*S[0]+Nn[i*3+1]*S[1]+Nn[i*3+2]*S[2];int sv=0;if(nl>0)for(int j=0;j<24;j++){for(int k=0;k<3;k++)d[k]=S[k]+(rf(&s)-.5f)*.028f;sv+=hit(o,d,200,1,&t)<0;}
 for(int j=0;j<rays;j++){float q[3],w[3]={1,1,1},m[3];memcpy(q,o,12);memcpy(m,Nn+i*3,12);cosd(m,(j+rf(&s))/rays,rf(&s),d);for(int b=0;b<=bounces;b++){int h=hit(q,d,200,0,&t);if(h<0){float c[3];skyc(d,c);for(int k=0;k<3;k++)acc[k]+=w[k]*c[k];break;}if(b==bounces)break;float*p=T+h*9,e1[3],e2[3],g[3];for(int k=0;k<3;k++){e1[k]=p[3+k]-p[k];e2[k]=p[6+k]-p[k];}g[0]=e1[1]*e2[2]-e1[2]*e2[1];g[1]=e1[2]*e2[0]-e1[0]*e2[2];g[2]=e1[0]*e2[1]-e1[1]*e2[0];float l=1/sqrtf(g[0]*g[0]+g[1]*g[1]+g[2]*g[2]);if(g[0]*d[0]+g[1]*d[1]+g[2]*d[2]>0)l=-l;for(int k=0;k<3;k++){g[k]*=l;q[k]+=d[k]*t+g[k]*.004f;w[k]*=alb[h*3+k];}
  float c=g[0]*S[0]+g[1]*S[1]+g[2]*S[2],tt;if(c>0&&hit(q,S,200,1,&tt)<0)for(int k=0;k<3;k++)acc[k]+=w[k]*c*sunc[k];cosd(g,rf(&s),rf(&s),d);}}
 for(int k=0;k<3;k++)out[i*4+k]=acc[k]/rays;out[i*4+3]=sv/24.f;}}
void first(float*O,float*Dd,int n,float*out){for(int i=0;i<n;i++){float t;out[i]=hit(O+i*3,Dd+i*3,100,0,&t)<0?-1:t;}}
