import {selfTest} from './rules.js?v=2';
import {G,act,boot} from './net.js?v=2';
import {initBoard} from './board3d.js?v=2';
import {render,onBoardClick} from './ui.js?v=2';

selfTest();
initBoard(document.getElementById('stage'), onBoardClick);
window.game = {G, act, render}; // handy for testing from the console
boot();
