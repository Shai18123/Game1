import {selfTest} from './rules.js?v=8';
import {G,act,boot} from './net.js?v=8';
import {initBoard,boardDebug} from './board3d.js?v=8';
import {render,boardCallbacks} from './ui.js?v=8';

selfTest();
initBoard(document.getElementById('stage'), boardCallbacks);
window.game = {G, act, render, boardDebug}; // handy for testing from the console
boot();
