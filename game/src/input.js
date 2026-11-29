// WRECKYARD input — mouse drag/build and keyboard shortcuts.
// The canvas is scaled by CSS, so every pointer position is mapped back
// into the 1280x720 game space before it touches the physics.

export const TOOLS = [
  { id: 'grab', icon: '✋', name: 'Grab & throw', hint: 'Drag parts to throw them' },
  { id: 'plank', icon: '🪵', name: 'Plank', hint: 'Click two points to lay a plank' },
  { id: 'crate', icon: '📦', name: 'Crate', hint: 'Click to drop a crate' },
  { id: 'ball', icon: '🔴', name: 'Ball', hint: 'Click to drop a bouncy ball' },
  { id: 'wheel', icon: '🛞', name: 'Wheel', hint: 'Click to drop a wheel' },
  { id: 'balloon', icon: '🎈', name: 'Balloon', hint: 'Click to release a balloon' },
  { id: 'rocket', icon: '🚀', name: 'Rocket', hint: 'Click a part to strap a rocket to it' },
  { id: 'bomb', icon: '💣', name: 'Bomb', hint: 'Click to drop a bomb — it blows in 2s' },
  { id: 'rope', icon: '🪢', name: 'Rope link', hint: 'Click two parts to rope them together' },
  { id: 'spring', icon: '🌀', name: 'Spring link', hint: 'Click two parts to spring them together' },
  { id: 'pin', icon: '📌', name: 'Pin in place', hint: 'Click a part to pin it to the sky' },
  { id: 'erase', icon: '🧽', name: 'Remove part', hint: 'Click a part to remove it' },
];

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.tool = 'grab';
    this.mouse = { x: 0, y: 0, down: false };
    this.dragPoint = null;   // physics point currently grabbed
    this.dragOffset = { x: 0, y: 0 };
    this.pending = null;     // first click of a two-click tool
    this.bombs = [];         // { point, fuse }
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', () => this.onUp());
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const p = this.toGame(e);
      this.game.eraseAt(p.x, p.y);
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  toGame(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.canvas.width,
      y: ((e.clientY - r.top) / r.height) * this.canvas.height,
    };
  }

  onDown(e) {
    const p = this.toGame(e);
    this.mouse = { ...p, down: true };
    this.game.sfx.unlocked = true;
    this.game.sfx.ensure();
    this.game.useTool(this.tool, p.x, p.y, this);
  }

  onMove(e) {
    const p = this.toGame(e);
    this.mouse = { ...p, down: this.mouse.down };
    if (this.dragPoint) {
      this.dragPoint.x = p.x - this.dragOffset.x;
      this.dragPoint.y = p.y - this.dragOffset.y;
      this.dragPoint.px = this.dragPoint.x;
      this.dragPoint.py = this.dragPoint.y;
    }
  }

  onUp() {
    this.mouse.down = false;
    this.dragPoint = null;
  }

  onKey(e) {
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); this.game.togglePlay(); return; }
    if (k === 'c') { this.game.clearYard(); return; }
    if (k === 'r') { this.game.loadDemoYard(); return; }
    if (k === 'm') { this.game.toggleSound(); return; }
    const idx = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].indexOf(k);
    if (idx >= 0 && idx < TOOLS.length) this.game.setTool(TOOLS[idx].id);
    if (k === 'g') this.game.setTool('grab');
    if (k === 'e') this.game.setTool('erase');
  }
}
