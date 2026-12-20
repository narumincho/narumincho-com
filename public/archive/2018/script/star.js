// 2017/06/29 star.js by narumincho
"use strict";
let vertex = 5;
let pos = 0;
let layer = 0;
let waitTime = -1;
const draw = SVG("drawing");
draw.viewbox(0, 0, 1000, 800);
setInterval(main, 1000 / 60);

function main() {
  overVertex();
  if(waitTime !== -1) {
    starWait();
    return;
  }
  if(layer > ((vertex - 1) / 2)) {
    overLayer();
    return;
  }
  overPos();
  pos += 1;
  drawStar();
}
function starWait() {
  waitTime += 1;
  if(45 < waitTime) {
    draw.clear();
    waitTime = -1;
  }
}

function overVertex() {
  if(vertex === 39) {
    vertex = 5;
  }
}

function overPos() {
  if(pos > (vertex - 1)) {
    pos = -1;
    layer += 1;
  }
}
function overLayer() {
  layer = 0;
  pos = -1;
  vertex += 2;
  waitTime = 0;
}
function drawStar() {
  const sPos = (pos * layer) % vertex,
    ePos = ((pos + 1) * layer) % vertex,
    sx = 400 * Math.cos(((sPos * 360 / vertex) - 90) / 180 * Math.PI) + 500,
    sy = 400 * Math.sin(((sPos * 360 / vertex) - 90) / 180 * Math.PI) + 400,
    ex = 400 * Math.cos(((ePos * 360 / vertex) - 90) / 180 * Math.PI) + 500,
    ey = 400 * Math.sin(((ePos * 360 / vertex) - 90) / 180 * Math.PI) + 400;
  draw.line(sx,sy,ex,ey).stroke({ width: 1 });
}