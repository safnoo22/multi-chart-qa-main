import React, { Component } from 'react';
import axios from 'axios';
import { connect } from 'react-redux';
import WorkflowLoader from './WorkflowLoader';

class InputField extends Component {
  constructor(props) {
    super(props);
    this.state = { charts_for_qa: "1188,1183", question_quality_threshold: 85, answer_quality_threshold: 85, number_of_questions: 5, isLoading: false, currentThreadId: null };
  }

  handleInputChange = (event) => { this.setState({ charts_for_qa: event.target.value }); };
  handleQuestionThresholdChange = (event) => { const value = parseInt(event.target.value) || 0; this.setState({ question_quality_threshold: Math.min(100, Math.max(0, value)) }); };
  handleAnswerThresholdChange = (event) => { const value = parseInt(event.target.value) || 0; this.setState({ answer_quality_threshold: Math.min(100, Math.max(0, value)) }); };
  handleNumberOfQuestionsChange = (event) => { const value = parseInt(event.target.value) || 1; this.setState({ number_of_questions: Math.min(10, Math.max(1, value)) }); };

  handleDownload = () => {
    const { questionsAndAnswers } = this.props;
    if (!questionsAndAnswers || questionsAndAnswers.length === 0) {
      alert('No questions and answers data available to download.');
      return;
    }

    // Create formatted data for download
    const downloadData = {
      generated_at: new Date().toISOString(),
      chart_ids: this.state.charts_for_qa.split(',').map(id => id.trim()),
      settings: {
        question_quality_threshold: this.state.question_quality_threshold,
        answer_quality_threshold: this.state.answer_quality_threshold,
        number_of_questions: this.state.number_of_questions,
        selected_concepts: this.props.selectedConcepts
      },
      questions_and_answers: questionsAndAnswers,
      total_questions: questionsAndAnswers.length
    };

    // Create and download the file
    const dataStr = JSON.stringify(downloadData, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    const exportFileDefaultName = `multichartqa_results_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  handleSubmit = async (event) => {
    event.preventDefault();
    this.props.save_questions_and_answers([]);
    const charts_for_qa_array = this.state.charts_for_qa.split(',').map(id => id.trim());
    const threadId = "test_thread_123";
    this.setState({ isLoading: true, currentThreadId: threadId });
    try {
      const response = await axios.post('http://127.0.0.1:5001/generate-questions', { chart_ids: charts_for_qa_array, selectedConcepts: this.props.selectedConcepts, question_quality_threshold: this.state.question_quality_threshold, answer_quality_threshold: this.state.answer_quality_threshold, number_of_questions: this.state.number_of_questions });
      if (response.data.success) {this.props.save_questions_and_answers(response.data.questions_and_answers)}
    } catch (error) { console.error("Error generating questions:", error)} 
    finally { setTimeout(() => { this.setState({ isLoading: false, currentThreadId: null }); }, 2000); }
  };


  render() {
    const { isLoading, currentThreadId } = this.state;
    return (
      <>
        <form onSubmit={this.handleSubmit} style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '14px', whiteSpace: 'nowrap', flex: '1', minWidth: '200px' }}>Chart IDs:<input type="text" value={this.state.charts_for_qa} onChange={this.handleInputChange} placeholder="Enter visualization IDs (e.g., 1188,1183)" disabled={isLoading} style={{ flex: '1', minWidth: '150px', marginLeft: '5px' }} /></label>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <label style={{ fontSize: '14px', whiteSpace: 'nowrap' }}>Questions Count:<input type="number" min="1" max="10" value={this.state.number_of_questions} onChange={this.handleNumberOfQuestionsChange} disabled={isLoading} style={{ width: '50px', marginLeft: '5px' }} /></label>
            <label style={{ fontSize: '14px', whiteSpace: 'nowrap' }}>Question Quality Threshold:<input type="number" min="0" max="100" value={this.state.question_quality_threshold} onChange={this.handleQuestionThresholdChange} disabled={isLoading} style={{ width: '60px', marginLeft: '5px' }} /></label>
            <label style={{ fontSize: '14px', whiteSpace: 'nowrap' }}>Answer Quality Threshold:<input type="number" min="0" max="100" value={this.state.answer_quality_threshold} onChange={this.handleAnswerThresholdChange} disabled={isLoading} style={{ width: '60px', marginLeft: '5px' }} /></label>
          </div>

          <button type="submit" disabled={isLoading} style={{ whiteSpace: 'nowrap' }}>{isLoading ? 'Processing...' : 'Generate Multi-Chart QA'}</button>
        </form>
        {isLoading && <WorkflowLoader show={isLoading} threadId={currentThreadId} markComplete={() => {this.setState({ isLoading: false, currentThreadId: null })}} />}
      </>
    );
  }
}

const mapDispatchToProps = (dispatch) => ({ save_questions_and_answers: (questions_and_answers) => dispatch({ type: 'SAVE_QUESTIONS_AND_ANSWERS', payload: questions_and_answers }), });
const mapStateToProps = (state) => ({ csvData: state.csvData, selectedConcepts: state.selectedConcepts, questionsAndAnswers: state.questionsAndAnswers });

export default connect(mapStateToProps, mapDispatchToProps)(InputField);
