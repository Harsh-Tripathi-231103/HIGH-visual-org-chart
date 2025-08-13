const chartEl = document.getElementById("chart");
const tooltipEl = document.getElementById("tooltip");
const width = chartEl.clientWidth || window.innerWidth;
const height = chartEl.clientHeight || window.innerHeight;

const svgRoot = d3.select("#chart")
  .append("svg")
  .attr("width", width)
  .attr("height", height);

const svgGroup = svgRoot.append("g");

const H_SPACING = 200;
const V_SPACING = 140;

const treeLayout = d3.tree().nodeSize([H_SPACING, V_SPACING]);

let zoom = d3.zoom()
  .scaleExtent([0.4, 2])
  .on("zoom", (event) => svgGroup.attr("transform", event.transform));

svgRoot.call(zoom);

let root;
let rawInitialData;
let nodeIdCounter = 0;

d3.json("data.json").then((data) => {
  rawInitialData = structuredClone(data);
  root = d3.hierarchy(structuredClone(rawInitialData), d => d.children);
  root.x0 = width / 2;
  root.y0 = 0;
  collapseDeeperThan(root, 1);
  update(root);
  centerRoot();
}).catch(err => {
  console.error("failed to load data.json:", err);
});

function update(source) {
  treeLayout(root);
  const nodes = root.descendants();
  const links = root.links();
  nodes.forEach(d => { d.y = d.depth * V_SPACING; });

  // LINKS
  const link = svgGroup.selectAll("path.link")
    .data(links, d => d.target.id);

  const linkEnter = link.enter().insert("path", "g")
    .attr("class", "link")
    .attr("d", d => {
      const o = { x: source.x0 ?? source.x, y: source.y0 ?? source.y };
      return straightLine(o, o);
    });

  linkEnter.merge(link)
    .transition().duration(300)
    .attr("d", d => straightLine(d.source, d.target));

  link.exit()
    .transition().duration(250)
    .attr("d", d => straightLine(source, source))
    .remove();

  // NODES
  const node = svgGroup.selectAll("g.node")
    .data(nodes, d => {
      if (!d.id) d.id = ++nodeIdCounter;
      return d.id;
    });

  const nodeEnter = node.enter().append("g")
    .attr("class", "node")
    .attr("transform", d => `translate(${source.x0 ?? source.x},${source.y0 ?? source.y})`)
    .on("mouseover", (event, d) => showTooltip(event, d))
    .on("mousemove", (event) => moveTooltip(event))
    .on("mouseout", hideTooltip);

  nodeEnter.append("rect")
    .attr("class", "node-card")
    .attr("x", -85)
    .attr("y", -22)
    .attr("width", 170)
    .attr("height", 54);

  // Image or initials
  nodeEnter.each(function(d) {
    if (d.data.image) {
      d3.select(this).append("image")
        .attr("class", "node-image")
        .attr("x", -78)
        .attr("y", -16)
        .attr("width", 32)
        .attr("height", 32)
        .attr("href", d.data.image);
    } else {
      const initials = getInitials(d.data.name);
      d3.select(this).append("circle")
        .attr("cx", -62)
        .attr("cy", 0)
        .attr("r", 16)
        .attr("fill", "#4a90e2");
      d3.select(this).append("text")
        .attr("class", "node-initials")
        .attr("x", -62)
        .attr("y", 1)
        .text(initials);
    }
  });

  // Name
  nodeEnter.append("text")
    .attr("class", "node-name")
    .attr("x", -38)
    .attr("y", -2)
    .text(d => d.data.name);

  // Title
  nodeEnter.append("text")
    .attr("class", "node-title")
    .attr("x", -38)
    .attr("y", 14)
    .text(d => d.data.title);

  // Toggle
  nodeEnter.each(function(d) {
    if (d.children || d._children) {
      const t = d3.select(this).append("g")
        .attr("class", "toggle")
        .attr("transform", "translate(0,36)")
        .style("cursor", "pointer")
        .on("click", (event, dd) => { event.stopPropagation(); toggleChildren(dd); });

      t.append("circle").attr("r", 9);
      t.append("text")
        .attr("dy", "0.35em")
        .attr("text-anchor", "middle");
    }
  });

  const nodeUpdate = nodeEnter.merge(node);
  nodeUpdate.transition().duration(300)
    .attr("transform", d => `translate(${d.x},${d.y})`);

  nodeUpdate.each(function(d) {
    const toggle = d3.select(this).select("g.toggle");
    if (d.children || d._children) {
      d3.select(this).select("g.toggle text")
        .text(d.children ? "–" : "+");
      toggle.style("display", null);
    } else {
      if (!toggle.empty()) toggle.style("display", "none");
    }
  });

  node.exit().transition().duration(250)
    .attr("transform", d => `translate(${source.x},${source.y})`)
    .remove();

  nodes.forEach(d => { d.x0 = d.x; d.y0 = d.y; });
}

function straightLine(s, d) {
  return `M${s.x},${s.y}V${(s.y + d.y) / 2}H${d.x}V${d.y}`;
}

function toggleChildren(d) {
  if (d.children) {
    d._children = d.children;
    d.children = null;
  } else if (d._children) {
    d.children = d._children;
    d._children = null;
  }
  update(d);
}

function collapseDeeperThan(node, maxDepth) {
  if (!node) return;
  if (node.depth >= maxDepth && node.children) {
    node._children = node.children;
    node.children = null;
  }
  if (node.children) node.children.forEach(ch => collapseDeeperThan(ch, maxDepth));
  if (node._children) node._children.forEach(ch => collapseDeeperThan(ch, maxDepth));
}

function centerRoot() {
  treeLayout(root);
  const tx = width / 2 - root.x;
  const ty = height * 0.18 - root.y;
  const t = d3.zoomIdentity.translate(tx, ty).scale(1);
  svgRoot.transition().duration(700).call(zoom.transform, t);
}

document.getElementById("resetBtn").addEventListener("click", () => {
  if (!rawInitialData) return;
  root = d3.hierarchy(structuredClone(rawInitialData), d => d.children);
  nodeIdCounter = 0;
  collapseDeeperThan(root, 1);
  update(root);
  centerRoot();
});
document.getElementById("zoomInBtn").addEventListener("click", () => {
  svgRoot.transition().duration(300).call(zoom.scaleBy, 1.2);
});
document.getElementById("zoomOutBtn").addEventListener("click", () => {
  svgRoot.transition().duration(300).call(zoom.scaleBy, 0.8);
});

// Helpers
function getInitials(name) {
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

// Tooltip functions
function showTooltip(event, d) {
  tooltipEl.innerHTML = `
    <strong>Name:</strong> ${d.data.name}<br/>
    <strong>JobTitle:</strong> ${d.data.title}<br/>
    <em>Click to expand</em>
  `;
  tooltipEl.style.opacity = 1;
  moveTooltip(event);
}

function moveTooltip(event) {
  tooltipEl.style.left = (event.pageX + 10) + "px";
  tooltipEl.style.top = (event.pageY + 10) + "px";
}

function hideTooltip() {
  tooltipEl.style.opacity = 0;
}
