import React, { Component } from 'react';
import { connect } from 'react-redux';
import * as d3 from 'd3';
import './App.css';
import ChartDisplayTooltip from './components/ChartDisplayTooltip';
import ScatterPlot from './components/ScatterPlot';
import InputField from './components/InputField';
import ResponseDisplay from './components/ResponseDisplay';
import charts_with_tsne_and_clusters from './Data/03-charts_with_tsne_and_clusters_with_context.csv';
import QuestionCategorization_30_charts from './Data/QuestionCategorization_30_charts.csv';

class App extends Component {
  componentDidMount() {
    const { saveCSVData } = this.props;
    
    // Load CSV data
    d3.csv(charts_with_tsne_and_clusters, (row) => {
      return {
        ...row,
        tsne_1: parseFloat(row.tsne_1),
        tsne_2: parseFloat(row.tsne_2),
      };
    })
      .then((data) => {
        saveCSVData(data);
      })
      .catch((error) => console.error('Error loading CSV data:', error));

    // Load response.json file
    this.loadResponseJSON();
  }

  loadResponseJSON = async () => {
    try {
      const response = await fetch('/response.json');
      if (response.ok) {
        const jsonData = await response.json();
        this.props.save_questions_and_answers(jsonData.questions_and_answers);
      } else {
        console.log('response.json file not found or could not be loaded');
      }
    } catch (error) {
      console.error('Error loading response.json:', error);
    }
  }

  render() {
    const { csvData } = this.props;

    if (!csvData || csvData.length === 0) {
      return (
        <div className="App">
          <div style={{ padding: '20px', textAlign: 'center' }}>
            <h2>Loading CSV data...</h2>
          </div>
        </div>
      );
    }

    return (
      <div className="App">
        <div className='row1'>
          <div className="scatterplot-container"> <ScatterPlot />  </div>
          <ChartDisplayTooltip />
        </div>
        <div className='row2'>
          <InputField onSubmit={(value) => console.log('Input submitted:', value)} />
        </div>
        <div className='row3'> <ResponseDisplay /> </div>
      </div>
    );
  }
}

const mapStateToProps = (state) => ({
  count: state.count,
  csvData: state.csvData,
});

const mapDispatchToProps = (dispatch) => ({
  saveCSVData: (data) => dispatch({ type: 'LOAD_CSV_DATA', payload: data }),
  save_questions_and_answers: (questions_and_answers) => dispatch({ type: 'SAVE_QUESTIONS_AND_ANSWERS', payload: questions_and_answers }),
});

export default connect(mapStateToProps, mapDispatchToProps)(App);
