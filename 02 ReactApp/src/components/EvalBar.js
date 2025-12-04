import React, { Component } from 'react';
import * as d3 from 'd3';

class EvalBar extends Component {
  constructor(props) {
    super(props);
    this.chartRef = React.createRef();
  }

  componentDidMount() { this.createBarChart(); }
  componentDidUpdate() { this.createBarChart(); }

  createBarChart() {
    console.log('Evaluation Data:', this.props.evaluation_data.question_scores, this.props.evaluation_data.answer_scores);
    const { feedback, overall_score, question_scores, answer_scores, ...others } = this.props.evaluation_data || {};
    d3.select(this.chartRef.current).selectAll("*").remove(); // Clear previous chart

//-----------------------------------------------------------------------------------
    const chartData = []; // Prepare data from both question_scores and answer_scores
    
    // User-friendly metric name mappings
    const metricNames = {
      'multi_chart_score': 'Multi-Chart Requirement',
      'clarity_score': 'Clarity & Specificity', 
      'depth_score': 'Analytical Depth',
      'feasibility_score': 'Feasibility',
      'accuracy_score': 'Accuracy',
      'completeness_score': 'Completeness',
      'synthesis_score': 'Multi-Chart Synthesis',
      'insight_score': 'Insight Quality'
    };
    
    // Add question scores with clear names
    if (question_scores) {
      Object.entries(question_scores).forEach(([key, value]) => {
        if (key !== 'feedback' && key !== 'overall_score') {
          const friendlyName = metricNames[key] || key.replace('_score', '').replace('_', ' ');
          chartData.push({ key: friendlyName, value: Number(value), category: 'question' });
        }
      });
    }
    // Add answer scores with clear names
    if (answer_scores) {
      Object.entries(answer_scores).forEach(([key, value]) => {
        if (key !== 'feedback' && key !== 'overall_score') {
          const friendlyName = metricNames[key] || key.replace('_score', '').replace('_', ' ');
          chartData.push({ key: friendlyName, value: Number(value), category: 'answer' });
        }
      });
    }
//-----------------------------------------------------------------------------------

    // Set dimensions and margins for horizontal chart
    const margin = { top: 10, right: 20, bottom: 40, left: 150 };
    const width = 300 - margin.left - margin.right;
    const height = Math.max(150, chartData.length * 25) - margin.top - margin.bottom;

    // Create SVG
    const svg = d3.select(this.chartRef.current).append("svg")
      .attr("width", width + margin.left + margin.right)
      .attr("height", height + margin.top + margin.bottom);
    const chart = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    // Create scales (swapped x and y for horizontal)
    const xScale = d3.scaleLinear().domain([0, 25]).range([0, width]);
    const yScale = d3.scaleBand().domain(chartData.map(d => d.key)).range([0, height]).padding(0.1);

    // Create color scale for categories
    const colorScale = d3.scaleOrdinal().domain(['question', 'answer']).range(['#4CAF50', '#2196F3']); // Green for questions, Blue for answers

    // Create horizontal bars
    chart.selectAll(".bar").data(chartData).enter().append("rect")
      .attr("class", "bar").attr("x", 0).attr("y", d => yScale(d.key))
      .attr("width", d => xScale(d.value)).attr("height", yScale.bandwidth())
      .attr("fill", d => colorScale(d.category)).attr("stroke-width", 1).attr("opacity", 0.8);

    // Add value labels at the end of bars
    chart.selectAll(".label").data(chartData).enter().append("text")
      .attr("class", "label").attr("x", d => xScale(d.value) + 5)
      .attr("y", d => yScale(d.key) + yScale.bandwidth() / 2).attr("dy", "0.35em")
      .text(d => d.value).style("font-size", "12px").style("font-weight", "bold");

    // Add X axis (bottom) with 6 ticks for better scale
    chart.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(xScale).ticks(6));
    // Add Y axis (left) - no rotation needed for horizontal
    chart.append("g").call(d3.axisLeft(yScale));
    
    // Add X axis label
    chart.append("text").attr("transform", `translate(${width / 2}, ${height + margin.bottom - 5})`)
      .style("text-anchor", "middle").style("font-size", "14px").text("Score");

    // Add Y axis label
    chart.append("text").attr("transform", "rotate(-90)").attr("y", 0 - margin.left)
      .attr("x", 0 - (height / 2)).attr("dy", "1em").style("text-anchor", "middle")
      .style("font-size", "14px").text("Metrics");
  }

  render() {
    return (
      <div className="eval-bar-container" style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          textAlign: 'center', padding: '20px', border: '1px solid #ddd', borderRadius: '5px', margin: '10px'
        }}>
        <h4 style={{ margin: '0 0 10px 0' }}>Evaluation Scores</h4>
        <div className='Legend' style={{ display: 'flex', gap: '15px', justifyContent: 'center', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ width: '12px', height: '12px', backgroundColor: '#4CAF50', marginRight: '5px' }}></div>
            <span style={{ fontSize: '11px' }}>Question Quality Metrics</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ width: '12px', height: '12px', backgroundColor: '#2196F3', marginRight: '5px' }}></div>
            <span style={{ fontSize: '11px' }}>Answer Quality Metrics</span>
          </div>
        </div>
        <div ref={this.chartRef}></div>
      </div>
    );
  }
}

export default EvalBar;