const edgeInput = document.getElementById("edgeInput");
const generateBtn = document.getElementById("generateBtn");
const clearBtn = document.getElementById("clearBtn");
const sampleBtn = document.getElementById("sampleBtn");
const runBfsBtn = document.getElementById("runBfsBtn");
const runDfsBtn = document.getElementById("runDfsBtn");
const pathBtn = document.getElementById("pathBtn");
const startNodeInput = document.getElementById("startNode");
const pathStartInput = document.getElementById("pathStart");
const pathEndInput = document.getElementById("pathEnd");
const svg = document.getElementById("graphSvg");
const edgesLayer = document.getElementById("edgesLayer");
const nodesLayer = document.getElementById("nodesLayer");
const emptyState = document.getElementById("emptyState");
const bfsOutput = document.getElementById("bfsOutput");
const dfsOutput = document.getElementById("dfsOutput");
const chromaticOutput = document.getElementById("chromaticOutput");
const timeOutput = document.getElementById("timeOutput");
const colorMapping = document.getElementById("colorMapping");
const insights = document.getElementById("insights");
const modeButtons = document.querySelectorAll(".mode");

const palette = [
  { name: "Red", value: "#ff5a76" },
  { name: "Green", value: "#52ffb8" },
  { name: "Blue", value: "#25a9ff" },
  { name: "Yellow", value: "#ffe66d" },
  { name: "Purple", value: "#9e6bff" }
];

const sampleGraph = `A-B
A-C
B-D
B-E
C-E
C-F
D-G
E-G
F-H
G-H
E-H`;

let graph = { nodes: [], edges: [], adjacency: new Map() };
let positions = new Map();
let colors = new Map();
let dragState = null;
let animationToken = 0;

function parseGraph(text) {
  const nodes = new Set();
  const edges = [];
  const edgeKeys = new Set();
  const adjacency = new Map();

  text.split(/\n+/).forEach((raw) => {
    const line = raw.trim();
    const match = line.match(/^([A-Za-z0-9_]+)\s*-\s*([A-Za-z0-9_]+)$/);
    if (!match) return;

    const a = match[1].toUpperCase();
    const b = match[2].toUpperCase();
    if (a === b) return;

    const key = [a, b].sort().join("--");
    if (edgeKeys.has(key)) return;

    edgeKeys.add(key);
    nodes.add(a);
    nodes.add(b);
    edges.push({ a, b, key });

    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());

    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
  });

  const sortedNodes = [...nodes].sort();
  sortedNodes.forEach((node) => {
    if (!adjacency.has(node)) adjacency.set(node, new Set());
  });

  return { nodes: sortedNodes, edges, adjacency };
}

function getStageSize() {
  const rect = svg.getBoundingClientRect();
  return {
    width: Math.max(rect.width, 360),
    height: Math.max(rect.height, 360)
  };
}

function layoutNodes(keepExisting = true) {
  const { width, height } = getStageSize();

  const radius = Math.max(105, Math.min(width, height) * 0.31);
  const centerX = width / 2;

  // This keeps the graph visually higher instead of falling too low.
  const centerY = height * 0.43;

  const next = new Map();

  graph.nodes.forEach((node, index) => {
    if (keepExisting && positions.has(node)) {
      next.set(node, clampPoint(positions.get(node), width, height));
      return;
    }

    const angle = (Math.PI * 2 * index) / Math.max(graph.nodes.length, 1) - Math.PI / 2;

    next.set(node, {
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius
    });
  });

  positions = next;
}

function clampPoint(point, width, height) {
  return {
    x: Math.min(Math.max(point.x, 34), width - 34),
    y: Math.min(Math.max(point.y, 34), height - 34)
  };
}

function renderGraph() {
  edgesLayer.innerHTML = "";
  nodesLayer.innerHTML = "";
  emptyState.style.display = graph.nodes.length ? "none" : "grid";

  graph.edges.forEach((edge) => {
    const start = positions.get(edge.a);
    const end = positions.get(edge.b);

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.classList.add("edge");
    line.dataset.edge = edge.key;
    line.setAttribute("x1", start.x);
    line.setAttribute("y1", start.y);
    line.setAttribute("x2", end.x);
    line.setAttribute("y2", end.y);
    edgesLayer.appendChild(line);
  });

  graph.nodes.forEach((node) => {
    const point = positions.get(node);

    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.classList.add("node-group");
    group.dataset.node = node;
    group.setAttribute("transform", `translate(${point.x}, ${point.y})`);

    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.classList.add("node-circle");
    circle.setAttribute("r", "22");
    circle.setAttribute("fill", colors.get(node)?.value || "#25e7ff");

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.classList.add("node-label");
    label.textContent = node;

    group.append(circle, label);
    group.addEventListener("pointerdown", (event) => beginDrag(event, node));
    group.addEventListener("click", () => clickNode(node));

    nodesLayer.appendChild(group);
  });
}

function updateGeometry() {
  graph.edges.forEach((edge) => {
    const line = edgesLayer.querySelector(`[data-edge="${edge.key}"]`);
    const start = positions.get(edge.a);
    const end = positions.get(edge.b);

    line.setAttribute("x1", start.x);
    line.setAttribute("y1", start.y);
    line.setAttribute("x2", end.x);
    line.setAttribute("y2", end.y);
  });

  graph.nodes.forEach((node) => {
    const group = nodesLayer.querySelector(`[data-node="${node}"]`);
    const point = positions.get(node);
    group.setAttribute("transform", `translate(${point.x}, ${point.y})`);
  });
}

function beginDrag(event, node) {
  const svgPoint = svg.createSVGPoint();
  svgPoint.x = event.clientX;
  svgPoint.y = event.clientY;

  const cursor = svgPoint.matrixTransform(svg.getScreenCTM().inverse());
  const start = positions.get(node);

  dragState = {
    node,
    offsetX: cursor.x - start.x,
    offsetY: cursor.y - start.y,
    moved: false
  };

  event.currentTarget.setPointerCapture(event.pointerId);
}

svg.addEventListener("pointermove", (event) => {
  if (!dragState) return;

  const svgPoint = svg.createSVGPoint();
  svgPoint.x = event.clientX;
  svgPoint.y = event.clientY;

  const cursor = svgPoint.matrixTransform(svg.getScreenCTM().inverse());
  const { width, height } = getStageSize();

  positions.set(dragState.node, clampPoint({
    x: cursor.x - dragState.offsetX,
    y: cursor.y - dragState.offsetY
  }, width, height));

  dragState.moved = true;
  updateGeometry();
});

svg.addEventListener("pointerup", () => {
  setTimeout(() => {
    dragState = null;
  }, 0);
});

function greedyColoring(clickedNode = null) {
  const started = performance.now();

  const sorted = [...graph.nodes].sort((a, b) => {
    if (a === clickedNode) return -1;
    if (b === clickedNode) return 1;
    return graph.adjacency.get(b).size - graph.adjacency.get(a).size || a.localeCompare(b);
  });

  const nextColors = new Map();
  const messages = [];

  sorted.forEach((node) => {
    const used = new Set();

    graph.adjacency.get(node).forEach((neighbor) => {
      if (nextColors.has(neighbor)) {
        used.add(nextColors.get(neighbor).name);
      }
    });

    const chosen = palette.find((color) => !used.has(color.name)) || palette[0];
    nextColors.set(node, chosen);

    messages.push(
      used.size
        ? `Node ${node} is colored ${chosen.name} because its neighbors already use ${[...used].join(", ")}.`
        : `Node ${node} receives ${chosen.name} because no processed neighbor blocks that color.`
    );
  });

  colors = nextColors;
  paintColors(clickedNode);
  updateColorOutput(performance.now() - started);

  setInsights([
    "GraphMind AI used greedy coloring and chose the first available safe color for each node.",
    ...messages.slice(0, 5),
    clickedNode
      ? `Clicked node ${clickedNode} was prioritized, then the graph was recolored dynamically.`
      : "Click any node to re-run coloring with that node as the priority."
  ]);
}

function paintColors(clickedNode = null) {
  graph.nodes.forEach((node) => {
    const circle = nodesLayer.querySelector(`[data-node="${node}"] .node-circle`);
    const group = nodesLayer.querySelector(`[data-node="${node}"]`);

    circle.setAttribute("fill", colors.get(node)?.value || "#25e7ff");
    group.classList.toggle("clicked", node === clickedNode);
  });

  if (clickedNode) {
    setTimeout(() => {
      nodesLayer.querySelector(`[data-node="${clickedNode}"]`)?.classList.remove("clicked");
    }, 1300);
  }
}

function updateColorOutput(duration) {
  const used = new Set([...colors.values()].map((color) => color.name));
  chromaticOutput.textContent = graph.nodes.length ? used.size : "-";
  timeOutput.textContent = `${duration.toFixed(2)} ms`;

  colorMapping.innerHTML = "";

  graph.nodes.forEach((node) => {
    const color = colors.get(node);
    const item = document.createElement("div");
    item.className = "mapping-item";
    item.innerHTML = `
      <span>${node}</span>
      <strong>${color.name}</strong>
      <i class="swatch" style="background:${color.value};color:${color.value}"></i>
    `;
    colorMapping.appendChild(item);
  });
}

function bfs(start) {
  const queue = [start];
  const visited = new Set([start]);
  const order = [];
  const treeEdges = [];

  while (queue.length) {
    const node = queue.shift();
    order.push(node);

    [...graph.adjacency.get(node)].sort().forEach((neighbor) => {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        treeEdges.push([node, neighbor]);
        queue.push(neighbor);
      }
    });
  }

  return { order, treeEdges };
}

function dfs(start) {
  const visited = new Set();
  const order = [];
  const treeEdges = [];

  function visit(node) {
    visited.add(node);
    order.push(node);

    [...graph.adjacency.get(node)].sort().forEach((neighbor) => {
      if (!visited.has(neighbor)) {
        treeEdges.push([node, neighbor]);
        visit(neighbor);
      }
    });
  }

  visit(start);
  return { order, treeEdges };
}

async function animateTraversal(type) {
  if (!graph.nodes.length) return;

  const token = ++animationToken;
  clearHighlights();
  setMode(type);

  const start = getStartNode();
  const started = performance.now();
  const result = type === "bfs" ? bfs(start) : dfs(start);

  if (type === "bfs") bfsOutput.textContent = result.order.join(" -> ");
  if (type === "dfs") dfsOutput.textContent = result.order.join(" -> ");

  timeOutput.textContent = `${(performance.now() - started).toFixed(2)} ms`;

  setInsights(type === "bfs"
    ? [
        `BFS starts at ${start}, uses a queue, and highlights discovery edges level by level.`,
        "BFS is used when the shortest unweighted route or nearest nodes matter.",
        `Traversal order: ${result.order.join(" -> ")}.`
      ]
    : [
        `DFS starts at ${start}, follows one branch deeply, and highlights each chosen path edge.`,
        "DFS is used for path exploration, connected components, and dependency chains.",
        `Traversal path: ${result.order.join(" -> ")}.`
      ]);

  nodesLayer.querySelector(`[data-node="${start}"]`)?.classList.add("active", "visited");
  await wait(500);

  for (const [from, to] of result.treeEdges) {
    if (token !== animationToken) return;

    nodesLayer.querySelectorAll(".node-group").forEach((node) => {
      node.classList.remove("active");
    });

    const edgeKey = [from, to].sort().join("--");
    edgesLayer.querySelector(`[data-edge="${edgeKey}"]`)?.classList.add("traversed");

    nodesLayer.querySelector(`[data-node="${from}"]`)?.classList.add("visited");
    nodesLayer.querySelector(`[data-node="${to}"]`)?.classList.add("active", "visited");

    await wait(650);
  }

  nodesLayer.querySelectorAll(".node-group").forEach((node) => {
    node.classList.remove("active");
  });
}

function shortestPath(start, end) {
  if (!graph.adjacency.has(start) || !graph.adjacency.has(end)) return [];

  const queue = [start];
  const previous = new Map([[start, null]]);

  while (queue.length) {
    const node = queue.shift();
    if (node === end) break;

    [...graph.adjacency.get(node)].sort().forEach((neighbor) => {
      if (!previous.has(neighbor)) {
        previous.set(neighbor, node);
        queue.push(neighbor);
      }
    });
  }

  if (!previous.has(end)) return [];

  const path = [];
  for (let current = end; current; current = previous.get(current)) {
    path.unshift(current);
  }

  return path;
}

function runShortestPath() {
  if (!graph.nodes.length) return;

  clearHighlights();
  setMode("path");

  const start = pathStartInput.value.trim().toUpperCase();
  const end = pathEndInput.value.trim().toUpperCase();
  const started = performance.now();
  const path = shortestPath(start, end);

  timeOutput.textContent = `${(performance.now() - started).toFixed(2)} ms`;

  if (!path.length) {
    setInsights([`No path found from ${start || "?"} to ${end || "?"}.`]);
    return;
  }

  path.forEach((node) => {
    nodesLayer.querySelector(`[data-node="${node}"]`)?.classList.add("visited");
  });

  for (let i = 0; i < path.length - 1; i++) {
    const key = [path[i], path[i + 1]].sort().join("--");
    edgesLayer.querySelector(`[data-edge="${key}"]`)?.classList.add("path");
  }

  setInsights([
    `Shortest path from ${start} to ${end}: ${path.join(" -> ")}.`,
    "Since all edges are unweighted, BFS gives the shortest path by edge count."
  ]);
}

function getStartNode() {
  const requested = startNodeInput.value.trim().toUpperCase();
  return graph.adjacency.has(requested) ? requested : graph.nodes[0];
}

function clearHighlights() {
  nodesLayer.querySelectorAll(".node-group").forEach((node) => {
    node.classList.remove("active", "visited", "clicked");
  });

  edgesLayer.querySelectorAll(".edge").forEach((edge) => {
    edge.classList.remove("traversed", "path");
  });
}

function clickNode(node) {
  if (dragState?.moved) return;
  clearHighlights();
  setMode("coloring");
  greedyColoring(node);
}

function setMode(mode) {
  modeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });
}

function setInsights(messages) {
  insights.innerHTML = "";
  messages.forEach((message) => {
    const p = document.createElement("p");
    p.textContent = message;
    insights.appendChild(p);
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateGraph(keepExisting = false) {
  animationToken++;
  graph = parseGraph(edgeInput.value);
  layoutNodes(keepExisting);
  renderGraph();
  clearHighlights();

  if (!graph.nodes.length) {
    bfsOutput.textContent = "-";
    dfsOutput.textContent = "-";
    chromaticOutput.textContent = "-";
    timeOutput.textContent = "-";
    colorMapping.textContent = "-";
    setInsights(["No valid edges found. Use format like A-B, one edge per line."]);
    return;
  }

  startNodeInput.value = graph.nodes[0];
  pathStartInput.value = graph.nodes[0];
  pathEndInput.value = graph.nodes[graph.nodes.length - 1];

  greedyColoring();
}

function clearGraph() {
  animationToken++;
  edgeInput.value = "";
  graph = { nodes: [], edges: [], adjacency: new Map() };
  positions = new Map();
  colors = new Map();
  renderGraph();

  bfsOutput.textContent = "-";
  dfsOutput.textContent = "-";
  chromaticOutput.textContent = "-";
  timeOutput.textContent = "-";
  colorMapping.textContent = "-";
  setInsights(["Graph cleared. Add edges to begin again."]);
}

generateBtn.addEventListener("click", () => generateGraph(false));
clearBtn.addEventListener("click", clearGraph);

sampleBtn.addEventListener("click", () => {
  edgeInput.value = sampleGraph;
  generateGraph(false);
});

runBfsBtn.addEventListener("click", () => animateTraversal("bfs"));
runDfsBtn.addEventListener("click", () => animateTraversal("dfs"));
pathBtn.addEventListener("click", runShortestPath);

modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;

    if (mode === "bfs") animateTraversal("bfs");
    if (mode === "dfs") animateTraversal("dfs");
    if (mode === "path") runShortestPath();

    if (mode === "coloring") {
      clearHighlights();
      setMode("coloring");
      greedyColoring();
    }
  });
});

window.addEventListener("resize", () => {
  layoutNodes(true);
  renderGraph();
  paintColors();
});

generateGraph(false);