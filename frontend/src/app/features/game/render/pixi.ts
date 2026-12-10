import { Application, Point, Graphics, Container } from 'pixi.js';
import { CellId, CellState, Coord, GameUpdate, PlayerId, PlayerMeta, FoodId, Food, GameSnapshot, ClientMessage, SequencedFactoryFactory, PlayerInput, ArenaConfig } from "@transcendence/shared/protocol";
import { moveCell, clampCoord } from "@transcendence/shared/game";
import 'pixi.js/math-extras';

function cssColor(name: string): string {
	return getComputedStyle(document.documentElement)
		.getPropertyValue(`--${name}`)
		.trim();
}

export interface InputSink {
	send(msg: ClientMessage): void;
}

/* 
Put in game console to test:
	const game = ng.getComponent(document.querySelector('app-game'));
	game.app.snapshot({
	type: 'snapshot', roomId: 'abcdefghij', you: '1', tick: 0,
	arena: { width: 800, height: 800 },
	players: {
		'1': { name: 'You',   color: '#f08409' },
		'2': { name: 'Enemy', color: '#3b82f6' },
	},
	cells: {
		'1': { owner: '1', pos: { x: 100, y: 100 }, radius: 25 },
		'2': { owner: '2', pos: { x: 500, y: 500 }, radius: 40 },
	},
	food: {
		f1: { pos: { x: 250, y: 150 }, radius: 5 },
		f2: { pos: { x: 300, y: 200 }, radius: 5 },
		f3: { pos: { x: 350, y: 250 }, radius: 5 },
	},
	});
*/

/* const game = ng.getComponent(document.querySelector('app-game'));
	game.app.snapshot({
	type: 'snapshot', roomId: 'abcdefghij', you: '1', tick: 0,
	arena: { width: 800, height: 800 },
	players: {
		'1': { name: 'You',   color: '#f08409' },
		'2': { name: 'Enemy', color: '#3b82f6' },
	},
	cells: {
		'1': { owner: '1', pos: { x: 100, y: 100 }, radius: 25 },
		'2': { owner: '1', pos: { x: 126, y: 100 }, radius: 25 },
		'3': { owner: '1', pos: { x: 152, y: 100 }, radius: 25 },
		'4': { owner: '2', pos: { x: 500, y: 500 }, radius: 40 },
	},
	food: {
		f1: { pos: { x: 250, y: 150 }, radius: 5 },
		f2: { pos: { x: 300, y: 200 }, radius: 5 },
		f3: { pos: { x: 350, y: 250 }, radius: 5 },
	},
	});
	*/

/* const game = ng.getComponent(document.querySelector('app-game'));
	game.app.snapshot({
	type: 'snapshot', roomId: 'abcdefghij', you: '1', tick: 0,
	arena: { width: 800, height: 800 },
	players: {
		'1': { name: 'You',   color: '#f08409' },
		'2': { name: 'Enemy', color: '#3b82f6' },
	},
	cells: {
		'1': { owner: '1', pos: { x: 100, y: 100 }, radius: 25 },
		'2': { owner: '2', pos: { x: 500, y: 500 }, radius: 40 },
		'3': { owner: '1', pos: { x: 126, y: 100 }, radius: 25 },
		'4': { owner: '1', pos: { x: 152, y: 100 }, radius: 25 },
		'5': { owner: '1', pos: { x: 178, y: 100 }, radius: 25 },
		'6': { owner: '1', pos: { x: 204, y: 100 }, radius: 25 },
		'7': { owner: '1', pos: { x: 126, y: 126 }, radius: 25 },
		'8': { owner: '1', pos: { x: 152, y: 126 }, radius: 25 },
		'9': { owner: '1', pos: { x: 178, y: 126 }, radius: 25 },
		'10': { owner: '1', pos: { x: 204, y: 126 }, radius: 25 },
		'11': { owner: '1', pos: { x: 270, y: 270 }, radius: 25 },
	},
	food: {
		f1: { pos: { x: 250, y: 150 }, radius: 5 },
		f2: { pos: { x: 300, y: 200 }, radius: 5 },
		f3: { pos: { x: 350, y: 250 }, radius: 5 },
	},
	});
	*/

export class PixiApp {
	private destroyed = false;
	readonly app = new Application();
	private arena: ArenaConfig = {width: 0, height: 0};
	private cells: Record<CellId, CellState> = {};
	private players: Record<PlayerId, PlayerMeta> = {};
	private food: Record<FoodId, Food> = {};
	private cellGraphics: Record<CellId, Graphics> = {};
	private foodGraphics: Record<FoodId, Graphics> = {};
	private id: PlayerId = "";
	private sink!: InputSink;
	private sinceLastSend = 0;
	private makeInput = SequencedFactoryFactory(0, PlayerInput);
	private arena?: ArenaConfig;
	private pendingSplit : boolean = false;
	private pendingEject : boolean = false;

	private foodLayer = new Container();
	private cellLayer = new Container();
	
	//TEMP temporary border for testing purposes
	private border = new Graphics();

	private keyDown = (e: KeyboardEvent): void => {
		if (e.repeat)
			return ;
		const t = e.target as HTMLElement | null;
		if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable))
			return ;
		switch (e.code) {
			case 'Space':
				e.preventDefault();
				this.pendingSplit = true;
				break;
			case 'KeyW':
				this.pendingEject = true;
				break;
		}
	}

	private getCellGraphic(id: CellId): Graphics {
		let g = this.cellGraphics[id];
		if (!g) {
			g = new Graphics();
			this.cellLayer.addChild(g);
			this.cellGraphics[id] = g;
		}
		return g;
	}

	private getFoodGraphic(id: FoodId): Graphics {
		let g = this.foodGraphics[id];
		if (!g) {
			g = new Graphics().circle(0, 0, 1).fill('#ffffff');
			this.foodLayer.addChild(g);
			this.foodGraphics[id] = g;
		}
		return g;
	}

	static async create(host: HTMLElement, sink: InputSink): Promise<PixiApp> {
		const engine = new PixiApp();
		engine.sink = sink;
		await engine.app.init({
			background: cssColor('game'),
			resizeTo: host,
		});
		host.appendChild(engine.app.canvas);
		engine.app.stage.addChild(engine.border, engine.foodLayer, engine.cellLayer);
		engine.startTicking();
		window.addEventListener('keydown', engine.keyDown);
		return engine;
	}

	private isBlocked(pos: Point, id: CellId): "wall" | "cell" | null {
		if (pos.x <= 0 || pos.x >= this.arena.width ||
			pos.y <= 0 || pos.y >= this.arena.height)
			return ("wall");

		for (const [otherId, otherCell] of Object.entries(this.cells)) {
			if (id === otherId) continue;
			let offset = pos.subtract(CoordToPoint(otherCell.pos));
			if (offset.magnitude() < otherCell.radius)
				return ("cell");
		}
		return (null);
	}

	private updateCell(cell: Graphics, radius: number, id: CellId) {
		const segments = 36;
		let points : Point[] = [];

		cell.clear();

		for (let i = 0; i < segments; i++) {
			const angle = (i / segments) * 2 * Math.PI;
			const dirX = Math.sin(angle);
			const dirY = -Math.cos(angle);

			let hitDist = radius;
			for (let d = 0; d <= radius; d += 1) {
				const pos = new Point(
					cell.position.x + dirX * d,
					cell.position.y + dirY * d,
				);
				let type = this.isBlocked(pos, id);
				if (type === "wall") {
					hitDist = Math.min(d, radius);
					break;
				}
				else if (type === "cell") {
					if (d < 0.9 * radius) continue;
					hitDist = Math.min(d + ((radius - d) / 2), radius);
					hitDist = Math.max(hitDist, 0.9 * radius);
					break;
				}
			}
			points.push(new Point(dirX * hitDist, dirY * hitDist));
		}

		const mid = (a: Point, b: Point) => new Point((a.x + b.x) / 2, (a.y + b.y) / 2);
		const start = mid(points[segments - 1], points[0]);
		cell.moveTo(start.x, start.y);
		for (let i = 0; i < segments; i++) {
			const next = points[(i + 1) % segments];
			const m = mid(points[i], next);
			cell.quadraticCurveTo(points[i].x, points[i].y, m.x, m.y, 0);
		}
		cell.closePath();
		cell.fill('#ffffff');
	}

	private constructor() {}

	private startTicking(): void {
		const { app } = this;
		app.ticker.add((time) => {
			if (this.destroyed) return;
			const arena = this.arena;
			if (arena === undefined) return; // no snapshot yet: nothing to draw or send
			const mousePos = app.renderer.events.pointer.global;

			this.sinceLastSend += time.deltaMS;
			// TEMP?: In the PR19 draft ClientMessage takes cells changed instead of mousepos, adjustments have been made for the next PR
			// following if statement has been moved to the bottom of the ticker so I can collect all changed cell and send them over
			if (this.sinceLastSend >= 50) {
				this.sinceLastSend -= 50;
				this.sink.send(this.makeInput({
					mouse: { x: mousePos.x, y: mousePos.y },
					split: this.pendingSplit,
					eject: this.pendingEject,
				}));
				this.pendingEject = false;
				this.pendingSplit = false;
			}
			for (const [id, cell] of Object.entries(this.cells))
			{
				if (cell.owner === this.id)
				{
					let cellWorldPos = CoordToPoint(clampCoord(moveCell(
						cell.pos, cell.radius, { x: mousePos.x, y: mousePos.y },
						arena.baseSpeed, arena.rampDistance,
						time.deltaMS / 1000,
					), arena, cell.radius / 2));
					
					// The following collision should eventually only work on friendly cells // they might still need some distortion
					// Upon collision enemy cells should either be eaten bsy the backend or a distortion should happen if neither is large enought ot eat the other
					for (const [otherId, otherCell] of Object.entries(this.cells)) {
						if (id === otherId) continue;
						if (otherCell.owner !== cell.owner) continue;
						let offset = cellWorldPos.subtract(CoordToPoint(otherCell.pos));
						let dist = offset.magnitude();
						if (dist >= cell.radius * 0.9 + otherCell.radius * 0.9)
							continue;
						const dir = dist < 1e-6 ? new Point(1, 0) : offset.multiplyScalar(1 / dist);
						cellWorldPos = CoordToPoint(otherCell.pos).add(dir.multiplyScalar(cell.radius * 0.9 + otherCell.radius * 0.9));
					}
					cell.pos = PointToCoord(cellWorldPos);
				}
			}
			for (const [id, cell] of Object.entries(this.cells)) {
				const graph = this.getCellGraphic(id);
				graph.position.set(cell.pos.x, cell.pos.y);
				this.updateCell(graph, cell.radius, id);
				graph.tint = this.players[cell.owner]?.color ?? '#ffffff';
			}
			for (const [id, f] of Object.entries(this.food))
			{
				const graph = this.getFoodGraphic(id);
				graph.position.set(f.pos.x, f.pos.y);
				graph.scale.set(f.radius);
			}
		});
	}

	public update(gu: GameUpdate): void {
		if (this.destroyed) return;
		for (const [id, cell] of Object.entries(gu.cells)) {
			if (cell == null) {
				delete this.cells[id];
				this.cellGraphics[id]?.destroy();
				delete this.cellGraphics[id];
			} else {
				this.cells[id] = cell;
			}
		}
		for (const [id, f] of Object.entries(gu.food)) {
			if (f === null) {
				delete this.food[id];
				this.foodGraphics[id]?.destroy();
				delete this.foodGraphics[id];
			} else {
				this.food[id] = f;
			}
		}
		for (const [id, p] of Object.entries(gu.players)) {
			if (p === null) delete this.players[id];
			else this.players[id] = p;
		}
	}

	public snapshot(snap: GameSnapshot): void {
		if (this.destroyed) return;

		for (const id of Object.keys(this.cellGraphics)) {
			if (!(id in snap.cells)) {
				this.cellGraphics[id].destroy();
				delete this.cellGraphics[id];
			}
			}
		for (const id of Object.keys(this.foodGraphics)) {
			if (!(id in snap.food)) {
				this.foodGraphics[id].destroy();
				delete this.foodGraphics[id];
			}
		}

			this.id = snap.you;
			this.arena = snap.arena;
			this.makeInput = SequencedFactoryFactory(snap.seq, PlayerInput);
			this.cells = structuredClone(snap.cells);
			this.players = snap.players;
			this.food = structuredClone(snap.food);
			this.arena = snap.arena;
			this.border
				.clear()
				.rect(0, 0, snap.arena.width, snap.arena.height)
				.stroke({ width: 4, color: cssColor('border') || '#ffffff', alignment: 1 });
	}

	destroy(): void {
		if (this.destroyed) return ;
		this.destroyed = true;
		this.app.destroy(true, { children: true });
		this.cellGraphics = {};
		this.foodGraphics = {};
		this.cells = {};
		this.food = {};
		this.players = {};
		window.removeEventListener('keydown', this.keyDown);
	}
}

function CoordToPoint(c: Coord): Point {
	return (new Point(c.x, c.y));
}

function PointToCoord(p: Point): Coord {
	return ({x: p.x, y: p.y });
}