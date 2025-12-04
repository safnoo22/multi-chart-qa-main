import React, { Component } from 'react';
import { connect } from 'react-redux';
import * as d3 from 'd3';

class ChartDisplayTooltip extends Component {
  constructor(props) {
    super(props);
    this.containerRef = React.createRef();
    this.tooltipRef = React.createRef();
  }

  componentDidMount() {
    this.createTooltip();
    this.renderImages();
  }

  componentDidUpdate(prevProps) {
    if (prevProps.selectedCharts !== this.props.selectedCharts || 
        prevProps.csvData !== this.props.csvData) {
      this.renderImages();
    }
  }

  componentWillUnmount() {
    // Clean up tooltip
    if (this.tooltipRef.current) {
      this.tooltipRef.current.remove();
    }
  }

  createTooltip() {
    // Create tooltip only if it doesn't exist
    if (!this.tooltipRef.current) {
      this.tooltipRef.current = d3.select("body").append("div").attr("class", "tooltip").style("position", "absolute").style("border", "1px solid black").style("padding", "10px").style("border-radius", "5px").style("visibility", "hidden").style("z-index", "10")
      .style("background", "rgba(247, 247, 247, 0.99)").style("width", "900px").node();
    }
  }

  renderImages() {
    if (!this.containerRef.current || !this.props.selectedCharts) {
      console.log("Container ref or selected charts not available");
      return;
    }

    console.log("Selected Charts:", this.props.selectedCharts);

    const container = d3.select(this.containerRef.current);
    const tooltip = d3.select(this.tooltipRef.current);

    // Clear existing content
    container.selectAll("*").remove();

    // Create image containers
    const imageContainers = container.selectAll(".chart-item").data(this.props.selectedCharts).enter().append("div").attr("class", "chart-item").style("display", "inline-block").style("margin", "10px");

    // Add images with error handling
    imageContainers.append("img")
      .attr("src", d => {
        console.log("Loading image for chart:", d);
        return `/charts/${d}.png`;
      })
      .attr("alt", d => `Chart ${d}`)
      .style("max-height", "300px")
      .style("cursor", "pointer")
      .on("mouseover", (event, d) => {
        const chartData = this.props.csvData.find(row => String(row.imageid) === String(d));
        console.log("Chart Data for tooltip:", chartData);
        tooltip
          .style("visibility", "visible")
          .html(`
            <p style="margin: 0;"><strong>Chart ID:</strong> ${d}</p>
            <div style="border: 1px solid #484848ff; padding: 8px; margin: 5px; border-radius: 4px;">
              <p style="margin: 5px 0 0 0;"><strong>Cleaned Attributes:</strong><br/>${chartData ? chartData["cleaned_attributes"] : 'No data available'}</p>
            </div>
            <div style="border: 1px solid #484848ff; padding: 8px; margin: 5px; border-radius: 4px;">
              <p style="margin: 5px 0 0 0;"><strong>Context:</strong><br/>${chartData ? chartData["context"] : 'No data available'}</p>
            </div>
          `);
      })
      .on("mousemove", (event) => {
        tooltip
          .style("top", `${event.pageY + 10}px`)
          .style("left", `${event.pageX - 450}px`);
      })
      .on("mouseout", () => {
        tooltip.style("visibility", "hidden");
      });
  }

  render() {
    if (!this.props.selectedCharts || !this.props.csvData) {
      return <div>Loading...</div>;
    }
    return <div className="chartdisplay-container" ref={this.containerRef}></div>;
  }
}

const mapStateToProps = (state) => ({
  selectedCharts: state.selectedCharts,
  csvData: state.csvData,
});

export default connect(mapStateToProps)(ChartDisplayTooltip);
