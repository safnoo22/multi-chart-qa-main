import React, { Component } from 'react';
import { connect } from 'react-redux';
import * as d3 from 'd3';

class ScatterPlot extends Component {
  constructor(props) {
    super(props);
    const scatterplotMargins = { top: 20, right: 10, bottom: 30, left: 10 };
    const scatterplotBaseWidth = 250;
    const scatterplotBaseHeight = 250;
    this.state = {
      scatterplotWidth: scatterplotBaseWidth + scatterplotMargins.left + scatterplotMargins.right, // Dynamically calculate width
      legendWidth: 380,
      scatterplotHeight: scatterplotBaseHeight + scatterplotMargins.top + scatterplotMargins.bottom, // Dynamically calculate height
      margins: scatterplotMargins, // Store margins in the state
    };
  }

  componentDidMount() {
    this.drawScatterPlot();
  }

  componentDidUpdate() {
    this.drawScatterPlot();
  }

  drawScatterPlot() {
    const opacity = 0.25;
    const { scatterplotWidth, legendWidth, scatterplotHeight, margins } = this.state;
    const { csvData, selectedCharts, selectedConcepts, updateSelectedCharts, updateSelectedConcepts } = this.props;
    const width = scatterplotWidth, height = scatterplotHeight;
    const circleRadius = 5;

    const svg = d3.select('.scatterplot_svg').attr('width', width + margins.left + margins.right + legendWidth)
    .attr('height', height + margins.top + margins.bottom).selectAll('g').data([null]).join('g')
    .attr('transform', `translate(${margins.left},${margins.top})`);

    const xScale = d3.scaleLinear().domain(d3.extent(csvData, (d) => d.tsne_1)).range([circleRadius, width-circleRadius]);
    const yScale = d3.scaleLinear().domain(d3.extent(csvData, (d) => d.tsne_2)).range([height-circleRadius, circleRadius]);
    const color = d3.scaleOrdinal(d3.schemeCategory10);

    svg.selectAll('circle').data(csvData).join('circle').attr('cx', (d) => xScale(d.tsne_1)).attr('cy', (d) => yScale(d.tsne_2)).attr('r', circleRadius).style('fill', (d) => color(d.concept))
    .attr("opacity", (d) => {
        if(selectedCharts.length > 0){
            return selectedCharts.includes(d.imageid) ? 1 : opacity
        }
        return 1;
    })
    .on('click', (event, d) => {
      const isSelected = selectedCharts.includes(d.imageid);
      const updatedCircles = isSelected ? selectedCharts.filter(circle => circle !== d.imageid) : [...selectedCharts, d.imageid];
      updateSelectedCharts(updatedCircles);
      
      // Get concepts from updated circles and update selectedConcepts
      const updatedConcepts = [...new Set(csvData.filter(item => updatedCircles.includes(item.imageid)).map(item => item.concept))];
      
      updateSelectedConcepts(updatedConcepts);
    });

    // Add legend
    const uniqueConcepts = Array.from(new Set(csvData.map(d => d.concept)));
    const legend = svg.selectAll('.legend').data(uniqueConcepts).join('g').attr('class', 'legend')
      .attr('transform', (d, i) => `translate(${width + 50}, ${i * 20})`)
      .style('cursor', 'pointer') // Set cursor to pointer on hover
      .style('opacity', (d) => {
        if (selectedConcepts.length > 0) {
          return selectedConcepts.includes(d) ? 1 : opacity; // Reduce opacity for non-selected concepts
        }
        return 1; // Full opacity if no concept is selected
      })
      .on('click', (event, concept) => {
        const isConceptSelected = selectedConcepts.includes(concept);
        const updatedConcepts = isConceptSelected ? selectedConcepts.filter(c => c !== concept) : [...selectedConcepts, concept];
        // Update selected charts based on all selected concepts
        const updatedCharts = updatedConcepts.length > 0 ? csvData.filter(d => updatedConcepts.includes(d.concept)).map(d => d.imageid) : [];
        updateSelectedCharts(updatedCharts);
        updateSelectedConcepts(updatedConcepts);
      });

    legend.selectAll('rect').data(d => [d]).join('rect').attr('width', 10).attr('height', 10).style('fill', (d) => color(d));
    legend.selectAll('text').data(d => [d]).join('text').attr('x', 15).attr('y', 6).text((d) => d).style('font-size', '12px')
    .attr('alignment-baseline', 'middle');
  }

  render() {
    const { scatterplotWidth, legendWidth, scatterplotHeight, margins } = this.state;
    const totalWidth = scatterplotWidth + legendWidth;
    const totalHeight = scatterplotHeight + margins.top + margins.bottom;
    return <div className="scatterplot-canvas" style={{ width: `${totalWidth}px`, height: `${totalHeight}px`, border: '1px solid gray', marginLeft: '20px' }}><svg className='scatterplot_svg'></svg></div>;
  }
}

const mapStateToProps = (state) => ({
  csvData: state.csvData,
  selectedCharts: state.selectedCharts,
  selectedConcept: state.selectedConcept,
  selectedConcepts: state.selectedConcepts,
});

const mapDispatchToProps = (dispatch) => ({
  updateSelectedCharts: (circles) => dispatch({ type: 'UPDATE_SELECTED_CHARTS', payload: circles }),
  updateSelectedConcept: (concept) => dispatch({ type: 'UPDATE_SELECTED_CONCEPT', payload: concept }),
  updateSelectedConcepts: (concepts) => dispatch({ type: 'UPDATE_SELECTED_CONCEPTS', payload: concepts }),
});

export default connect(mapStateToProps, mapDispatchToProps)(ScatterPlot);
