from flask import Flask, request, jsonify
from flask_cors import CORS
import base64
from chart_nodes import create_chart_qa_workflow, question_quality_threshold, answer_quality_threshold

app = Flask(__name__)
# Configure CORS to allow requests from React app
CORS(app, resources={
    r"/*": {
        "origins": ["http://localhost:3000", "http://127.0.0.1:3000"],
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"]
    }
})

# Initialize the workflow
chart_qa_app = create_chart_qa_workflow()

@app.route('/generate-questions', methods=['POST'])
def generate_questions():     
    data = request.get_json()
    chart_ids = data.get('chart_ids', [])
    selected_concepts = data.get('selectedConcepts', [])
    request_question_threshold = data.get('question_quality_threshold', question_quality_threshold)
    request_answer_threshold = data.get('answer_quality_threshold', answer_quality_threshold)
    request_number_of_questions = data.get('number_of_questions', 5)
    
    base64_chart_data = [base64.b64encode(open("charts/"+chart_id.strip()+".png", "rb").read()).decode('utf-8') for chart_id in chart_ids] # Generate base64 images from chart_ids
    
    config = {"configurable": {"thread_id": "test_thread_123"}}
    initial_state = {"base64_chart_data": base64_chart_data, "chart_insights": {}, "generated_questions": [], "questions_and_answers": [], "question_evaluation_results": {}, "answer_evaluation_results": {}, "final_output": {}, "error": "", "selected_concepts": selected_concepts, "question_retry_count": 0, "answer_retry_count": 0, "max_retries": 3, "question_quality_threshold": request_question_threshold, "answer_quality_threshold": request_answer_threshold, "number_of_questions": request_number_of_questions, "question_improvement_feedback": "", "answer_improvement_feedback": "", "question_quality_met": False, "answer_quality_met": False}
    result = chart_qa_app.invoke(initial_state, config) # Execute the entire workflow
    
    # Return the final output
    if result and result.get("final_output") and result["final_output"]:
        return jsonify(result["final_output"])
    else:
        print("❌ No final output generated")
        return jsonify({"error": "Workflow execution failed"}), 500

@app.route('/workflow-status/<thread_id>', methods=['GET'])
def get_workflow_status(thread_id):
    """Get the status of a running workflow"""
    try:
        config = {"configurable": {"thread_id": thread_id}}
        # Get the current state
        current_state = chart_qa_app.get_state(config)
        return jsonify({"success": True, "current_node": current_state.next if current_state else None, "state_data": current_state.values if current_state else None})
    except Exception as e:
        return jsonify({"error": f"Error getting workflow status: {str(e)}"}), 500

if __name__ == '__main__':
    import logging
    class SelectiveFilter(logging.Filter):
        def filter(self, record):
            # Hide GET requests but show other methods (POST, PUT, DELETE, etc.)
            return not ('GET' in record.getMessage() and 'workflow-status' in record.getMessage())
    log = logging.getLogger('werkzeug')
    log.addFilter(SelectiveFilter())
    print("🚀 Starting Multi-Chart QA Server on port 5001...")
    app.run(debug=True, port=5001, host='127.0.0.1')