import React, { Component } from "react";
import * as d3 from "d3";
import "./WorkflowLoader.css";

class WorkflowLoader extends Component {
  constructor(props) {
    super(props);

    this.state = {
      currentNode: "Initializing...",
      elapsedTime: 0,
      questionRetryCount: 0,
      answerRetryCount: 0,
    };

    // Visual / logical steps.. QC is merged with evaluate
    this.steps = [
      "analyze_charts",
      "generate_questions",
      "evaluate_questions_qc",
      "generate_answers",
      "evaluate_answers_qc",
      "finalize_output",
    ];

    // Text for Current Step
    this.nodeDescriptions = {
      analyze_charts: "Analyzing Charts",
      generate_questions: "Generating Questions",
      evaluate_questions_qc: "Evaluating & Quality Checking Questions",
      generate_answers: "Generating Answers",
      evaluate_answers_qc: "Evaluating & Quality Checking Answers",
      finalize_output: "Finalizing Results",
    };

    // Text inside the node circles (multi-line)
    this.nodeLabels = {
      analyze_charts: ["ANALYZE", "CHARTS"],
      generate_questions: ["GENERATE", "QUESTIONS"],
      evaluate_questions_qc: ["EVALUATE", "QUESTIONS", "/ QC"],
      generate_answers: ["GENERATE", "ANSWERS"],
      evaluate_answers_qc: ["EVALUATE", "ANSWERS", "/ QC"],
      finalize_output: ["FINALIZE", "OUTPUT"],
    };

    this.COLOR_CURRENT = "#007bff";
    this.COLOR_CURRENT_STROKE = "#0056b3";
    this.COLOR_DONE = "#28a745";
    this.COLOR_DEFAULT = "black";
    this.COLOR_NODE_BORDER = "#444";
  }

  componentDidMount() {
    this.startTime = Date.now();

    const fetchWorkflowStatus = () => {
      fetch("http://127.0.0.1:5001/workflow-status/test_thread_123")
        .then((r) => r.json())
        .then((data) => {
          const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
          const rawNode = data.current_node?.[0] || "Processing...";
          const stageNode = this.mapToStage(rawNode);

          this.setState({
            currentNode: stageNode,
            elapsedTime: elapsed,
            questionRetryCount: data.state_data?.question_retry_count || 0,
            answerRetryCount: data.state_data?.answer_retry_count || 0,
          });
        })
        .catch(() => {
          const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
          this.setState({
            currentNode: "Connection error...",
            elapsedTime: elapsed,
            questionRetryCount: 0,
            answerRetryCount: 0,
          });
        });
    };

    this.drawWorkflow();
    fetchWorkflowStatus();
    this.pollInterval = setInterval(fetchWorkflowStatus, 1000);
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevState.currentNode !== this.state.currentNode) {
      this.updateWorkflowColors();
    }
  }

  componentWillUnmount() {
    if (this.pollInterval) clearInterval(this.pollInterval);
  }

  // Map raw backend node IDs to merged "stage" IDs so evaluate + QC are treated as same step
  mapToStage(nodeId) {
    if (!nodeId) return "Processing...";

    switch (nodeId) {
      case "evaluate_questions":
      case "question_quality_check":
        return "evaluate_questions_qc";
      case "evaluate_answers":
      case "answer_quality_check":
        return "evaluate_answers_qc";
      default:
        return this.steps.includes(nodeId) ? nodeId : nodeId;
    }
  }

  drawWorkflow() {
    const R = 45;
    const ROW_Y_SPACING = 180;
    const COL_X_SPACING = 300;
    const START_X = 50;
    const START_Y = 110;

    this.nodes = [
      ["analyze_charts", "generate_questions", "evaluate_questions_qc"],
      ["generate_answers", "evaluate_answers_qc", "finalize_output"],
    ];

    this.flatNodes = [];

    this.nodes.forEach((row, rowIndex) => {
      row.forEach((id, colIndex) => {
        this.flatNodes.push({
          id,
          x: START_X + colIndex * COL_X_SPACING,
          y: START_Y + rowIndex * ROW_Y_SPACING,
        });
      });
    });

    const idToNode = {};
    this.flatNodes.forEach((n) => (idToNode[n.id] = n));

    this.links = [
      { source: "analyze_charts", target: "generate_questions", type: "line" },
      { source: "generate_questions", target: "evaluate_questions_qc", type: "line" },
      { source: "evaluate_questions_qc", target: "generate_questions", type: "loop_top" },
      { source: "evaluate_questions_qc", target: "generate_answers", type: "diag" },
      { source: "generate_answers", target: "evaluate_answers_qc", type: "line" },
      { source: "evaluate_answers_qc", target: "generate_answers", type: "loop_bottom" },
      { source: "evaluate_answers_qc", target: "finalize_output", type: "line" },
    ];

    const svg = d3.select("#workflow-svg");

    svg.append("defs");

    this.createMarker("arrow-default", this.COLOR_DEFAULT);
    this.createMarker("arrow-blue", this.COLOR_CURRENT);
    this.createMarker("arrow-green", this.COLOR_DONE);

    this.linkSelection = svg
      .selectAll("path.link")
      .data(this.links)
      .enter()
      .append("path")
      .attr("class", "link")
      .attr("stroke", this.COLOR_DEFAULT)
      .attr("stroke-width", 3)
      .attr("fill", "none")
      .attr("marker-end", "url(#arrow-default)")
      .attr("d", (l) => {
        const s = idToNode[l.source];
        const t = idToNode[l.target];
        const sx = s.x,
          sy = s.y,
          tx = t.x,
          ty = t.y;

        if (l.type === "line") return `M${sx + R},${sy} L${tx - R},${ty}`;
        if (l.type === "diag") return `M${sx},${sy + R} L${tx},${ty - R}`;
        if (l.type === "loop_top")
          return `M${sx},${sy - R} C${sx + 80},${sy - 90} ${tx - 80},${ty - 90} ${tx},${ty - R}`;
        // loop_bottom
        return `M${sx},${sy + R} C${sx + 80},${sy + 120} ${tx - 80},${ty + 120} ${tx},${ty + R}`;
      });

    this.nodeSelection = svg
      .selectAll("g.node")
      .data(this.flatNodes)
      .enter()
      .append("g")
      .attr("class", "node")
      .attr("transform", (d) => `translate(${d.x},${d.y})`);

    this.nodeSelection
      .append("circle")
      .attr("r", R)
      .attr("stroke", this.COLOR_NODE_BORDER)
      .attr("stroke-width", 3)
      .attr("fill", "white");

    const nodeLabels = this.nodeLabels;

    this.nodeSelection
      .append("text")
      .attr("text-anchor", "middle")
      .attr("font-size", 14)
      .attr("font-weight", 700)
      .selectAll("tspan")
      .data((d) => nodeLabels[d.id] || d.id.split("_").map((x) => x.toUpperCase()))
      .enter()
      .append("tspan")
      .attr("x", 0)
      .attr("dy", (_, i) => (i === 0 ? "-8" : "18"))
      .text((x) => x);

    this.updateWorkflowColors();
  }

  createMarker(id, color) {
    const defs = d3.select("#workflow-svg").select("defs");
    defs
      .append("marker")
      .attr("id", id)
      .attr("markerWidth", 6)
      .attr("markerHeight", 6)
      .attr("refX", 5)
      .attr("refY", 3)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,0 L0,6 L6,3 z")
      .attr("fill", color);
  }

  updateWorkflowColors() {
    const { currentNode } = this.state;
    const steps = this.steps;

    const indexOf = (id) => steps.indexOf(id);
    const curIdx = indexOf(currentNode);

    const isNodeDone = (id) => {
      const idx = indexOf(id);
      return idx !== -1 && idx < curIdx;
    };

    const prevNode = curIdx > 0 ? steps[curIdx - 1] : undefined;
    const nextNodes = this.links
      .filter((l) => l.source === currentNode)
      .map((l) => l.target);

    // Color node circles
    d3.selectAll("g.node circle")
      .attr("fill", (d) =>
        d.id === currentNode
          ? this.COLOR_CURRENT
          : isNodeDone(d.id)
          ? this.COLOR_DONE
          : "white"
      )
      .attr("stroke", (d) =>
        d.id === currentNode ? this.COLOR_CURRENT_STROKE : this.COLOR_NODE_BORDER
      );

    const svgDefs = d3.select("#workflow-svg").select("defs");

    // Color links (including diagonal) and their arrowheads
    d3.selectAll("path.link").each((l, idx, nodes) => {
      const path = d3.select(nodes[idx]);

      let color = this.COLOR_DEFAULT;

      if (prevNode && l.source === prevNode) {
        color = this.COLOR_DONE;
      }

      if (l.source === currentNode && nextNodes.includes(l.target)) {
        color = this.COLOR_CURRENT;
      }

      if (isNodeDone(l.source) && isNodeDone(l.target)) {
        color = this.COLOR_DONE;
      }

      const markerId = `arrow-${idx}-${color.replace("#", "")}`;

      if (svgDefs.select(`#${markerId}`).empty()) {
        svgDefs
          .append("marker")
          .attr("id", markerId)
          .attr("markerWidth", 6)
          .attr("markerHeight", 6)
          .attr("refX", 5)
          .attr("refY", 3)
          .attr("orient", "auto")
          .append("path")
          .attr("d", "M0,0 L0,6 L6,3 z")
          .attr("fill", color);
      }

      path.attr("stroke", color).attr("marker-end", `url(#${markerId})`);
    });
  }

  render() {
    if (!this.props.show) return null;

    const { currentNode, elapsedTime, questionRetryCount, answerRetryCount } = this.state;

    const progressIndex = this.steps.indexOf(currentNode);
    const progressPercentage =
      progressIndex >= 0 ? ((progressIndex + 1) / this.steps.length) * 100 : 0;

    const currentStepDescription = this.nodeDescriptions[currentNode] || currentNode;

    return (
      <div className="workflow-loader-overlay">
        <div className="workflow-loader-container">
          <div className="workflow-loader-content">
            <h3>Generating Questions and Answers...</h3>

            <div className="status-text">
              Please wait while we analyze your charts and generate questions and answers.
            </div>

            <div className="workflow-visualization-container">
              <svg id="workflow-svg" width="720" height="420"></svg>
            </div>

            <div
              className="current-node"
              style={{
                background: `linear-gradient(to right, rgba(0,123,255,0.35) ${progressPercentage}%, rgba(248,249,250,0.15) ${progressPercentage}%)`,
              }}
            >
              Current Step: <strong>{currentStepDescription}</strong>
            </div>

            <div className="elapsed-time">
              Time: <strong>{elapsedTime}s</strong>
            </div>

            <div className="retry-counts-container">
              <div className="retry-count">
                Question Retries: <strong>{questionRetryCount}</strong>
              </div>
              <div className="retry-count">
                Answer Retries: <strong>{answerRetryCount}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

export default WorkflowLoader;
