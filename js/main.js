import {selfTest} from './rules.js?v=6';
import {G,act,boot} from './net.js?v=6';
import {initBoard,boardDebug} from './board3d.js?v=6';
import {render,boardCallbacks} from './ui.js?v=6';

selfTest();
initBoard(document.getElementById('stage'), boardCallbacks);
window.game = {G, act, render, boardDebug}; // handy for testing from the console
boot();
