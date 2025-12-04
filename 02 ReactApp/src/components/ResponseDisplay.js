import React, { Component } from 'react';
import { connect } from 'react-redux';
import EvalBar from './EvalBar';

class ResponseDisplay extends Component {
  componentDidMount() {
    const { questionsAndAnswers } = this.props;
    if (questionsAndAnswers && questionsAndAnswers.length > 0) {
      const chartNeededQuestions = questionsAndAnswers.filter(item => 
        item.chart_needed_for_answer && item.chart_needed_for_answer.toLowerCase() === "yes"
      );
    }
  }

  handleRowClick = (item, index) => {
    // Add your click handling logic here
    console.log('chart_data:', item.chart_data);
    // Example: You could dispatch an action, show a modal, navigate, etc.
  }

  render() {
    const { questionsAndAnswers } = this.props;
    if (!questionsAndAnswers || questionsAndAnswers.length === 0) {
      return (
        <div style={{ padding: '10px', border: '1px solid gray', borderRadius: '5px' }}>
          <h3>Multi-Chart Question-Answer Pairs:</h3>
          <p>Select visualizations and click "Generate Multi-Chart QA" to analyze cross-chart relationships.</p>
        </div>
      );
    }

    // Sort questionsAndAnswers by overall_score in descending order (highest first)
    const sortedQuestionsAndAnswers = [...questionsAndAnswers].sort((a, b) => {
      const scoreA = a.evaluation?.overall_score || 0;
      const scoreB = b.evaluation?.overall_score || 0;
      return scoreB - scoreA; // Descending order
    });

    return (
      <>
        <h3>Multi-Chart Question-Answer Pairs:</h3>
        <div className='question_answer_container' style={{ maxHeight: '600px', overflowY: 'auto', padding: '10px' }}>
        {sortedQuestionsAndAnswers.map((item, index) => (
          <div className="row3_items" key={index} style={{ marginBottom: '20px', padding: '10px', border: '1px solid #ccc', borderRadius: '5px', cursor: 'pointer' }} 
               onClick={() => this.handleRowClick(item, index)}>
            <div className='item1'>
              <p><strong>Question {index + 1}:</strong> {item.question}</p>
              <p><strong>Answer:</strong> {item.answer}</p>
              <p><strong>Question Quality Score:</strong> {item.evaluation?.question_scores?.overall_score || 0} / 100</p>
              <p><strong>Answer Quality Score:</strong> {item.evaluation?.answer_scores?.overall_score || 0} / 100</p>
              <p><strong>Overall Score:</strong> {item.evaluation.overall_score} / 100</p>
            </div>
            <div className='item2'> <EvalBar evaluation_data={item.evaluation} /> </div>
          </div>
        ))}
      </div>
      </>
    );
  }
}

const mapStateToProps = (state) => ({
  questionsAndAnswers: state.questionsAndAnswers,
});

export default connect(mapStateToProps)(ResponseDisplay);
