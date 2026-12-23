import {writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {BRAND_MARK as M} from '../frontend/src/lib/brand-mark.ts';
const root=fileURLToPath(new URL('../frontend/assets/',import.meta.url));
mkdirSync(root,{recursive:true});
const art=(mono=false)=>mono?'<defs><mask id="knockout"><rect width="100" height="100" fill="white"/><path d="'+M.trail+'" fill="black" stroke="black" stroke-width="2"/><path d="'+M.seams+'" stroke="black" stroke-width="1.75" stroke-linecap="round"/></mask><mask id="seams"><rect width="100" height="100" fill="white"/><path d="'+M.seams+'" stroke="black" stroke-width="1.75" stroke-linecap="round"/></mask></defs><g fill="white" mask="url(#knockout)">'+M.stumps.map(d=>'<path d="'+d+'"/>').join('')+'</g><path d="'+M.trail+'" fill="white"/><circle cx="'+M.ball.cx+'" cy="'+M.ball.cy+'" r="'+M.ball.r+'" fill="white" mask="url(#seams)"/>':M.stumps.map(d=>'<path d="'+d+'" fill="'+M.white+'"/>').join('')+'<path d="'+M.trail+'" fill="'+M.lavender+'" stroke="'+M.background+'" stroke-width="2" stroke-linejoin="round"/><circle cx="'+M.ball.cx+'" cy="'+M.ball.cy+'" r="'+M.ball.r+'" fill="'+M.white+'"/><path d="'+M.seams+'" stroke="'+M.background+'" stroke-width="1.75" stroke-linecap="round" fill="none"/>';
function render(name:string,size:number,background:boolean,scale=1,mono=false,artwork=art(mono)){
 const content='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 100 100">'+(background?'<rect width="100" height="100" fill="'+M.background+'"/>':'')+'<g transform="translate('+(50*(1-scale))+' '+(50*(1-scale))+') scale('+scale+')">'+artwork+'</g></svg>';
 const vector=join(root,name+'.svg');writeFileSync(vector,content);execFileSync('inkscape',[vector,'--export-type=png','--export-filename='+join(root,name+'.png'),'--export-width='+size,'--export-height='+size],{stdio:'ignore'});
}
render('icon',1024,true,.93);
render('android-icon-foreground',1024,false,.78);
render('android-icon-monochrome',1024,false,.78,true);
// The 100-point native image and SeamReveal share a centered 12-point dot.
render('splash-icon',512,false,1,false,'<circle cx="50" cy="50" r="6" fill="'+M.lavender+'"/>');
render('favicon',96,true,1);
