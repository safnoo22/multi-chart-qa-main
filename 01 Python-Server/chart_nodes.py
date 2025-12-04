import json
import os
from typing import Dict, List, Any, TypedDict
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.output_parsers import JsonOutputParser
from langchain_openai import ChatOpenAI
import openai
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver

# Initialize OpenAI client and LangChain
client = openai.OpenAI(api_key=os.environ["OPENAI_API_KEY"])
llm = ChatOpenAI(model="gpt-4o", temperature=0.7)
question_quality_threshold = 85  # Threshold for question quality
answer_quality_threshold = 90   # Threshold for answer quality
# Define the state structure
class ChartQAState(TypedDict):
    base64_chart_data: List[str]  # Base64 encoded charts
    chart_insights: Dict[str, Any]  # Analyzed chart insights
    generated_questions: List[Dict[str, Any]]  # Generated questions only
    questions_and_answers: List[Dict[str, Any]]  # Complete Q&As with answers
    question_evaluation_results: Dict[str, Any]  # Question quality evaluation
    answer_evaluation_results: Dict[str, Any]  # Answer quality evaluation
    final_output: Dict[str, Any]  # Final formatted output
    error: str  # Error tracking
    selected_concepts: List[str]  # Selected concepts from frontend
    # Quality control fields
    question_retry_count: int  # Number of question retry attempts
    answer_retry_count: int  # Number of answer retry attempts
    max_retries: int  # Maximum allowed retries
    question_quality_threshold: int  # Minimum score threshold for questions (default: 85)
    answer_quality_threshold: int  # Minimum score threshold for answers (default: 90)
    number_of_questions: int  # Number of questions to generate (default: 5)
    question_improvement_feedback: str  # Feedback for improving questions
    answer_improvement_feedback: str  # Feedback for improving answers
    question_quality_met: bool  # Whether question quality threshold was met
    answer_quality_met: bool  # Whether answer quality threshold was met

# --------------------------------------------------------------------------------------- Node 1: Analyze charts and extract key insights
def analyze_charts_node(state: ChartQAState) -> ChartQAState:
    print("\n🔍 Starting chart analysis node..........................................................")
    try:
        charts = state["base64_chart_data"]
        print(f"📊 Analyzing {len(charts)} charts")
        
        # Prepare messages for chart analysis
        parser = JsonOutputParser()
        analysis_prompt = [SystemMessage(content=(
            "You are a data visualization expert. Analyze the provided charts and extract key insights. For each chart, identify: chart type, main trends, key data points, relationships between variables. "
            "Focus on insights that could be used to generate multi-chart comparison questions. Return your analysis as a JSON object with this structure: "
            '{"chart_insights": [{"chart_index": 1, "chart_type": "bar chart", "main_trend": "increasing", "key_points": ["point1", "point2"], "variables": ["x", "y"]}, ...], "cross_chart_opportunities": ["opportunity1", "opportunity2"]}\n\n'
            f"{parser.get_format_instructions()}"
        ))]

        # Add charts to the prompt
        for i, chart in enumerate(charts):
            analysis_prompt.append(HumanMessage(content=[ {"type": "text", "text": f"Chart {i+1}:"}, {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{chart}"}}]))
    
        response = llm.invoke(analysis_prompt)        
        
        try:
            chart_insights = parser.parse(response.content) # Parse the response using LangChain output parser
        except Exception as parse_error:
            print("LangChain parser failed")
        
        state["chart_insights"] = chart_insights
        print("✅ Chart analysis completed successfully")
        return state
        
    except Exception as e:
        print("Chart analysis failed")
        state["error"] = str(e)
        return state

# --------------------------------------------------------------------------------------- Node 2: Generate multi-chart questions only
def generate_questions_node(state: ChartQAState) -> ChartQAState:
    print(f"\n🎯 Starting question generation node (Attempt {state.get('question_retry_count', 0) + 1}) ..........................................")
    try: 
        charts, insights, selected_concepts = state["base64_chart_data"], state["chart_insights"], state.get("selected_concepts", [])
        improvement_feedback = state.get("question_improvement_feedback", "")
        number_of_questions = state.get("number_of_questions", 5)
        
        parser = JsonOutputParser()
        system_msg_content = ( "You are an expert multi-chart question generation specialist. Your task is to create sophisticated questions that require analyzing and synthesizing information from multiple charts.\n\n")
        
        # Add concept-focused instructions if concepts are provided
        if selected_concepts:
            system_msg_content += ( f"CONCEPT FOCUS:\n The user has selected these specific concepts: {', '.join(selected_concepts)}\n"
                f"Generate questions that specifically explore relationships, comparisons, and insights related to these concepts across the multiple charts.\n"
                f"Prioritize questions that synthesize information about: {', '.join(selected_concepts)}\n\n"
            )
        
        system_msg_content += ( "REQUIREMENTS:\n"
            f"1. Generate EXACTLY {number_of_questions} high-quality questions that CANNOT be answered using a single chart alone\n"
            "2. Focus on cross-chart comparisons, correlations, trends, and relationships\n"
            "3. Questions should be clear, specific, and analytically meaningful\n"
            "4. DO NOT generate answers - only questions\n\n"
            
            "OUTPUT FORMAT:\n"
            f'Generate exactly {number_of_questions} questions in this JSON structure:\n'
            '{"questions": [{"question": "Your multi-chart question", "charts_used": [1, 2, 3], "question_type": "comparison/trend/correlation/analysis"}, ...additional questions...]}\n\n'
            f"{parser.get_format_instructions()}"
        )
        
        # Add improvement feedback if this is a retry
        if improvement_feedback:
            system_msg_content += f"\n\nIMPORTANT IMPROVEMENT FEEDBACK: {improvement_feedback} \n Please address these specific areas for improvement in your question generation."
        
        # Prepare messages for question generation
        question_generation_prompt = [SystemMessage(content=system_msg_content)]

        # Add charts and insights
        for i, chart in enumerate(charts):
            question_generation_prompt.append(HumanMessage(content=[ {"type": "text", "text": f"Chart {i+1}:"}, {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{chart}"}}]))
        
        question_generation_prompt.append(HumanMessage(content=f"Chart Analysis: {json.dumps(insights, indent=2)}"))
        
        # Add selected concepts information if available
        if selected_concepts:
            concept_prompt = f"Selected Concepts: {', '.join(selected_concepts)}\nPlease focus your questions on exploring relationships and comparisons specifically related to these concepts across the multiple charts."
            question_generation_prompt.append(HumanMessage(content=concept_prompt))
        
        response = llm.invoke(question_generation_prompt)
        
        # Parse response using LangChain output parser
        try:
            questions_data = parser.parse(response.content)
        except Exception as parse_error:
            print(f"LangChain parser failed, falling back to manual parsing: {parse_error}")
        
        state["generated_questions"] = questions_data.get("questions", [])
        
        print(f"✅ Generated {len(state['generated_questions'])} questions successfully")
        return state
        
    except Exception as e:
        error_msg = f"Question generation error: {str(e)}"
        print(f"❌ Question generation failed: {error_msg}")
        state["error"] = error_msg
        return state
    
# --------------------------------------------------------------------------------------- Node 3: Evaluate question quality
def evaluate_questions_node(state: ChartQAState) -> ChartQAState:
    print("\n🔍 Starting question evaluation node.................................................................")
    try:
        charts = state["base64_chart_data"]
        generated_questions = state["generated_questions"]
        
        if not generated_questions:
            state["question_evaluation_results"] = {"error": "No questions to evaluate"}
            return state
        
        # Format questions for evaluation
        questions_text = ""
        for i, q in enumerate(generated_questions, 1):
            questions_text += f"{q.get('question', '')}\n"
            questions_text += f"Charts used: {q.get('charts_used', 'Not specified')}\n"
            questions_text += f"Question type: {q.get('question_type', 'Not specified')}\n\n"
        
        # Prepare evaluation messages
        parser = JsonOutputParser()
        eval_msgs = [SystemMessage(content=(
            "You are an expert evaluator for multi-chart question quality. Evaluate questions based on:\n"
            "1. Multi-chart requirement (25 points): Does the question genuinely require multiple charts to answer?\n"
            "2. Clarity and specificity (25 points): Is the question clear, specific, and well-formulated?\n"
            "3. Analytical depth (25 points): Does the question promote meaningful analysis and insight?\n"
            "4. Feasibility (25 points): Can the question be reasonably answered using the provided charts?\n\n"
            "Return evaluation as JSON: "
            '{"overall_score": 85, "multi_chart_score": 25, "clarity_score": 20, "depth_score": 22, "feasibility_score": 18, '
            '"feedback": "Overall feedback", "individual_evaluations": [{"question_number": 1, "score": 85, "multi_chart": 25, "clarity": 20, "depth": 22, "feasibility": 18, "feedback": "Detailed feedback"}]}\n\n'
            f"{parser.get_format_instructions()}"
        ))]
        
        # Add charts
        for i, chart in enumerate(charts):
            eval_msgs.append(HumanMessage(content=[ {"type": "text", "text": f"Chart {i+1}:"}, {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{chart}"}}]))

        # Add questions to evaluate
        eval_msgs.append(HumanMessage(content=f"Evaluate these questions:\n\n{questions_text}"))
        
        # Get evaluation
        response = llm.invoke(eval_msgs)
        
        # Parse evaluation using LangChain output parser
        question_evaluation_results = parser.parse(response.content)
        state["question_evaluation_results"] = question_evaluation_results
        
        print(f"✅ Question evaluation completed. Score: {question_evaluation_results.get('overall_score', 0)}")
        return state
        
    except Exception as e:
        state["error"] = f"Question evaluation error: {str(e)}"
        return state

# --------------------------------------------------------------------------------------- Node 4: Generate answers for approved questions
def generate_answers_node(state: ChartQAState) -> ChartQAState:
    print(f"\n💬 Starting answer generation node (Attempt {state.get('answer_retry_count', 0) + 1}) ..........................................")
    try: 
        charts, insights = state["base64_chart_data"], state["chart_insights"]
        generated_questions = state["generated_questions"]
        improvement_feedback = state.get("answer_improvement_feedback", "")
        
        if not generated_questions:
            state["error"] = "No questions available for answer generation"
            return state
        
        parser = JsonOutputParser()
        system_msg_content = ( "You are an expert multi-chart answer generation specialist. Your task is to create comprehensive, analytical answers for the provided questions using multiple charts.\n\n"
            
            "REQUIREMENTS:\n"
            "1. Create comprehensive, analytical answers that demonstrate multi-chart synthesis\n"
            "2. Ensure answers are factually accurate based on the charts provided\n"
            "3. Reference specific data points and trends from multiple charts\n"
            "4. Provide detailed, insightful responses that justify cross-chart analysis\n\n"
            
            "OUTPUT FORMAT:\n"
            'Generate answers in this JSON structure:\n'
            '{"questions_and_answers": [{"question": "question text", "answer": "Your comprehensive analysis-based answer", "charts_used": [1, 2, 3]}, ...]}\n\n'
            f"{parser.get_format_instructions()}"
        )
        
        # Add improvement feedback if this is a retry
        if improvement_feedback:
            system_msg_content += f"\n\nIMPORTANT IMPROVEMENT FEEDBACK: {improvement_feedback} \n Please address these specific areas for improvement in your answer generation."
        
        # Prepare messages for answer generation
        answer_generation_prompt = [SystemMessage(content=system_msg_content)]

        # Add charts and insights
        for i, chart in enumerate(charts):
            answer_generation_prompt.append(HumanMessage(content=[ {"type": "text", "text": f"Chart {i+1}:"}, {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{chart}"}}]))
        
        answer_generation_prompt.append(HumanMessage(content=f"Chart Analysis: {json.dumps(insights, indent=2)}"))
        
        # Add questions to answer
        questions_text = "Please generate comprehensive answers for these questions:\n\n"
        for i, q in enumerate(generated_questions, 1):
            questions_text += f"{q.get('question', '')}\n"
            questions_text += f"Charts to use: {q.get('charts_used', 'All charts')}\n\n"
        
        answer_generation_prompt.append(HumanMessage(content=questions_text))
        
        response = llm.invoke(answer_generation_prompt)
        
        # Parse response using LangChain output parser
        try:
            qa_data = parser.parse(response.content)
        except Exception as parse_error:
            print(f"LangChain parser failed, falling back to manual parsing: {parse_error}")
        
        state["questions_and_answers"] = qa_data.get("questions_and_answers", [])
        
        print(f"✅ Generated answers for {len(state['questions_and_answers'])} questions successfully")
        return state
        
    except Exception as e:
        error_msg = f"Answer generation error: {str(e)}"
        print(f"❌ Answer generation failed: {error_msg}")
        state["error"] = error_msg
        return state

# --------------------------------------------------------------------------------------- Node 5: Evaluate answer quality
def evaluate_answers_node(state: ChartQAState) -> ChartQAState:
    print("\n📝 Starting answer evaluation node.................................................................")
    try:
        charts = state["base64_chart_data"]
        questions_and_answers = state["questions_and_answers"]
        
        if not questions_and_answers:
            state["answer_evaluation_results"] = {"error": "No answers to evaluate"}
            return state
        
        # Format Q&As for evaluation
        qa_text = ""
        for i, qa in enumerate(questions_and_answers, 1):
            qa_text += f"{qa.get('question', '')}\n"
            qa_text += f"{qa.get('answer', '')}\n"
            qa_text += f"Charts used: {qa.get('charts_used', 'Not specified')}\n\n"
        
        # Prepare evaluation messages
        parser = JsonOutputParser()
        eval_msgs = [SystemMessage(content=(
            "You are an expert evaluator for multi-chart answer quality. Evaluate answers based on:\n"
            "1. Accuracy (25 points): Are answers factually correct based on the charts?\n"
            "2. Completeness (25 points): Are answers comprehensive and thorough?\n"
            "3. Multi-chart synthesis (25 points): Do answers effectively use multiple charts?\n"
            "4. Insight quality (25 points): Do answers provide meaningful insights and analysis?\n\n"
            "Return evaluation as JSON: "
            '{"overall_score": 85, "accuracy_score": 25, "completeness_score": 20, "synthesis_score": 22, "insight_score": 18, '
            '"feedback": "Overall feedback", "individual_evaluations": [{"question_number": 1, "score": 85, "accuracy": 25, "completeness": 20, "synthesis": 22, "insight": 18, "feedback": "Detailed feedback"}]}\n\n'
            f"{parser.get_format_instructions()}"
        ))]
        
        # Add charts
        for i, chart in enumerate(charts):
            eval_msgs.append(HumanMessage(content=[ {"type": "text", "text": f"Chart {i+1}:"}, {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{chart}"}}]))

        # Add Q&As to evaluate
        eval_msgs.append(HumanMessage(content=f"Evaluate these answers:\n\n{qa_text}"))
        
        # Get evaluation
        response = llm.invoke(eval_msgs)
        
        # Parse evaluation using LangChain output parser
        answer_evaluation_results = parser.parse(response.content)
        state["answer_evaluation_results"] = answer_evaluation_results
        
        print(f"✅ Answer evaluation completed. Score: {answer_evaluation_results.get('overall_score', 0)}")
        return state
        
    except Exception as e:
        state["error"] = f"Answer evaluation error: {str(e)}"
        return state
# --------------------------------------------------------------------------------------- Node 6: Question Quality Checker with Retry Logic
def question_quality_checker_node(state: ChartQAState) -> ChartQAState:
    print("\n🔍 Starting question quality checker node........................................................")
    try:
        evaluation_results = state.get("question_evaluation_results", {})
        retry_count = state.get("question_retry_count", 0)
        max_retries = state.get("max_retries", 3)
        quality_threshold_val = state.get("question_quality_threshold", question_quality_threshold)
        overall_score = evaluation_results.get("overall_score", 0)
        
        print(f"Question Quality Score: {overall_score}/{quality_threshold_val}")
        print(f"Question Retry Count: {retry_count}/{max_retries}")
        
        # Check if quality threshold is met
        if overall_score >= quality_threshold_val:
            print("✅ Question quality threshold met! Proceeding to answer generation...")
            state["question_quality_met"] = True
            state["question_improvement_feedback"] = f"Excellent question quality achieved with score {overall_score}/{quality_threshold_val}"
            return state
        
        # Check if we've reached max retries
        if retry_count >= max_retries:
            print(f"Maximum question retries ({max_retries}) reached. Proceeding with current quality...")
            state["question_quality_met"] = False
            state["question_improvement_feedback"] = f"Maximum retries reached. Final question score: {overall_score}/{quality_threshold_val}"
            return state
        
        # Generate improvement feedback for retry
        print("Question quality below threshold. Generating improvement feedback...")
        
        improvement_prompt = f"""
        Based on the question evaluation results below, provide specific improvement suggestions for generating better multi-chart questions.
        
        Current Question Evaluation:
        - Overall Score: {overall_score}/100 (Target: {quality_threshold_val})
        - Multi-chart Score: {evaluation_results.get('multi_chart_score', 0)}/25
        - Clarity Score: {evaluation_results.get('clarity_score', 0)}/25  
        - Depth Score: {evaluation_results.get('depth_score', 0)}/25
        - Feasibility Score: {evaluation_results.get('feasibility_score', 0)}/25
        
        Individual Question Feedback: {json.dumps(evaluation_results.get('individual_evaluations', []), indent=2)}
        
        Provide 3-5 specific, actionable improvement suggestions focusing on the lowest-scoring areas.
        Be concise and specific about what needs to be enhanced in the questions.
        """
        
        feedback_prompt = [ SystemMessage(content="You are an expert at providing improvement feedback for multi-chart question generation."), HumanMessage(content=improvement_prompt)]
        
        feedback_response = llm.invoke(feedback_prompt)
        improvement_feedback = feedback_response.content
        
        # Update state for retry
        state["question_retry_count"] = retry_count + 1
        state["question_quality_met"] = False
        state["question_improvement_feedback"] = improvement_feedback
        
        print(f"Question improvement feedback generated. Retry {state['question_retry_count']}/{max_retries}")
        print(f"Feedback: {improvement_feedback[:200]}...")

        return state
        
    except Exception as e:
        print("Question quality checker failed")
        return state

# --------------------------------------------------------------------------------------- Node 7: Answer Quality Checker with Retry Logic
def answer_quality_checker_node(state: ChartQAState) -> ChartQAState:
    print("\n📝 Starting answer quality checker node........................................................")
    try:
        evaluation_results = state.get("answer_evaluation_results", {})
        retry_count = state.get("answer_retry_count", 0)
        max_retries = state.get("max_retries", 3)
        quality_threshold_val = state.get("answer_quality_threshold", answer_quality_threshold)
        overall_score = evaluation_results.get("overall_score", 0)
        
        print(f"Answer Quality Score: {overall_score}/{quality_threshold_val}")
        print(f"Answer Retry Count: {retry_count}/{max_retries}")
        
        # Check if quality threshold is met
        if overall_score >= quality_threshold_val:
            print("✅ Answer quality threshold met! Proceeding to finalization...")
            state["answer_quality_met"] = True
            state["answer_improvement_feedback"] = f"Excellent answer quality achieved with score {overall_score}/{quality_threshold_val}"
            return state
        
        # Check if we've reached max retries
        if retry_count >= max_retries:
            print(f"Maximum answer retries ({max_retries}) reached. Proceeding with current quality...")
            state["answer_quality_met"] = False
            state["answer_improvement_feedback"] = f"Maximum retries reached. Final answer score: {overall_score}/{quality_threshold_val}"
            return state
        
        # Generate improvement feedback for retry
        print("Answer quality below threshold. Generating improvement feedback...")
        
        improvement_prompt = f"""
        Based on the answer evaluation results below, provide specific improvement suggestions for generating better answers to multi-chart questions.
        
        Current Answer Evaluation:
        - Overall Score: {overall_score}/100 (Target: {quality_threshold_val})
        - Accuracy Score: {evaluation_results.get('accuracy_score', 0)}/25
        - Completeness Score: {evaluation_results.get('completeness_score', 0)}/25  
        - Synthesis Score: {evaluation_results.get('synthesis_score', 0)}/25
        - Insight Score: {evaluation_results.get('insight_score', 0)}/25
        
        Individual Answer Feedback: {json.dumps(evaluation_results.get('individual_evaluations', []), indent=2)}
        
        Provide 3-5 specific, actionable improvement suggestions focusing on the lowest-scoring areas.
        Be concise and specific about what needs to be enhanced in the answers.
        """
        
        feedback_prompt = [ SystemMessage(content="You are an expert at providing improvement feedback for multi-chart answer generation."), HumanMessage(content=improvement_prompt)]
        
        feedback_response = llm.invoke(feedback_prompt)
        improvement_feedback = feedback_response.content
        
        # Update state for retry
        state["answer_retry_count"] = retry_count + 1
        state["answer_quality_met"] = False
        state["answer_improvement_feedback"] = improvement_feedback
        
        print(f"Answer improvement feedback generated. Retry {state['answer_retry_count']}/{max_retries}")
        print(f"Feedback: {improvement_feedback[:200]}...")

        return state
        
    except Exception as e:
        print("Answer quality checker failed")
        return state
    
# --------------------------------------------------------------------------------------- Node 8: Finalize output with quality metadata
def finalize_output_node(state: ChartQAState) -> ChartQAState:
    """Node 8: Combine results with evaluation scores and quality control metadata"""
    print("🎯 Starting finalize output node...")
    try:
        questions_and_answers = state["questions_and_answers"]
        question_evaluation = state.get("question_evaluation_results", {})
        answer_evaluation = state.get("answer_evaluation_results", {})
        question_retry_count = state.get("question_retry_count", 0)
        answer_retry_count = state.get("answer_retry_count", 0)
        question_quality_met = state.get("question_quality_met", False)
        answer_quality_met = state.get("answer_quality_met", False)
        question_threshold = state.get("question_quality_threshold", question_quality_threshold)
        answer_threshold = state.get("answer_quality_threshold", answer_quality_threshold)
        
        print(f"📝 Processing {len(questions_and_answers)} questions")
        print(f"📊 Question Quality: {'✅ PASSED' if question_quality_met else '⚠️ BELOW THRESHOLD'}")
        print(f"📊 Answer Quality: {'✅ PASSED' if answer_quality_met else '⚠️ BELOW THRESHOLD'}")
        
        # Enrich Q&As with evaluation data
        enriched_qa = []
        question_individual_evals = question_evaluation.get("individual_evaluations", [])
        answer_individual_evals = answer_evaluation.get("individual_evaluations", [])
        
        for i, qa in enumerate(questions_and_answers):
            enriched_item = qa.copy()
            
            # Find corresponding question evaluation
            question_eval = None
            for eval_item in question_individual_evals:
                if eval_item.get("question_number") == i + 1:
                    question_eval = eval_item
                    break
            
            # Find corresponding answer evaluation
            answer_eval = None
            for eval_item in answer_individual_evals:
                if eval_item.get("question_number") == i + 1:
                    answer_eval = eval_item
                    break
            
            # Add evaluation scores
            enriched_item["evaluation"] = {
                "question_scores": {
                    "overall_score": question_eval.get("score", 50) if question_eval else 50,
                    "multi_chart_score": question_eval.get("multi_chart", 12) if question_eval else 12,
                    "clarity_score": question_eval.get("clarity", 12) if question_eval else 12,
                    "depth_score": question_eval.get("depth", 13) if question_eval else 13,
                    "feasibility_score": question_eval.get("feasibility", 13) if question_eval else 13,
                    "feedback": question_eval.get("feedback", "No question feedback available") if question_eval else "No question feedback available"
                },
                "answer_scores": {
                    "overall_score": answer_eval.get("score", 50) if answer_eval else 50,
                    "accuracy_score": answer_eval.get("accuracy", 12) if answer_eval else 12,
                    "completeness_score": answer_eval.get("completeness", 13) if answer_eval else 13,
                    "synthesis_score": answer_eval.get("synthesis", 12) if answer_eval else 12,
                    "insight_score": answer_eval.get("insight", 13) if answer_eval else 13,
                    "feedback": answer_eval.get("feedback", "No answer feedback available") if answer_eval else "No answer feedback available"
                },
                # Combined overall score for compatibility
                "overall_score": ((question_eval.get("score", 50) if question_eval else 50) + 
                                (answer_eval.get("score", 50) if answer_eval else 50)) // 2,
                "feedback": f"Question: {question_eval.get('feedback', 'No feedback') if question_eval else 'No feedback'}. Answer: {answer_eval.get('feedback', 'No feedback') if answer_eval else 'No feedback'}"
            }
            
            enriched_qa.append(enriched_item)
        
        # Create final output with quality control metadata
        final_output = {
            "success": True,
            "questions_and_answers": enriched_qa,
            "overall_evaluation": {
                "question_evaluation": {
                    "overall_score": question_evaluation.get("overall_score", 50),
                    "multi_chart_score": question_evaluation.get("multi_chart_score", 12),
                    "clarity_score": question_evaluation.get("clarity_score", 13),
                    "depth_score": question_evaluation.get("depth_score", 12),
                    "feasibility_score": question_evaluation.get("feasibility_score", 13),
                    "feedback": question_evaluation.get("feedback", "Question evaluation completed")
                },
                "answer_evaluation": {
                    "overall_score": answer_evaluation.get("overall_score", 50),
                    "accuracy_score": answer_evaluation.get("accuracy_score", 12),
                    "completeness_score": answer_evaluation.get("completeness_score", 13),
                    "synthesis_score": answer_evaluation.get("synthesis_score", 12),
                    "insight_score": answer_evaluation.get("insight_score", 13),
                    "feedback": answer_evaluation.get("feedback", "Answer evaluation completed")
                }
            },
            "quality_control": {
                "question_quality": {
                    "threshold_met": question_quality_met,
                    "total_attempts": question_retry_count + 1,
                    "final_score": question_evaluation.get("overall_score", 0),
                    "threshold": question_threshold,
                    "status": "PASSED" if question_quality_met else "BELOW THRESHOLD"
                },
                "answer_quality": {
                    "threshold_met": answer_quality_met,
                    "total_attempts": answer_retry_count + 1,
                    "final_score": answer_evaluation.get("overall_score", 0),
                    "threshold": answer_threshold,
                    "status": "PASSED" if answer_quality_met else "BELOW THRESHOLD"
                },
                "overall_status": "PASSED" if (question_quality_met and answer_quality_met) else "PARTIAL" if (question_quality_met or answer_quality_met) else "FAILED",
                "improvement_cycle": f"Question attempts: {question_retry_count + 1}, Answer attempts: {answer_retry_count + 1}"
            },
            "chart_insights": state["chart_insights"],
            "chart_count": len(state["base64_chart_data"]),
            "questions_evaluated": len(questions_and_answers)
        }
        
        state["final_output"] = final_output
        print(f"✅ Final output created with quality control metadata")
        print(f"🎯 Overall Quality Status: {final_output['quality_control']['overall_status']}")
        
        return state
        
    except Exception as e:
        error_msg = f"Finalization error: {str(e)}"
        print(f"❌ {error_msg}")
        import traceback
        print(f"❌ Finalize traceback: {traceback.format_exc()}")
        state["error"] = error_msg
        return state

# --------------------------------------------------------------------------------------- Decision Functions
def question_quality_decision_function(state: ChartQAState) -> str:
    """Decide whether to retry questions or proceed to answer generation"""
    question_quality_met = state.get("question_quality_met", False)
    question_retry_count = state.get("question_retry_count", 0)
    max_retries = state.get("max_retries", 3)
    
    if question_quality_met or question_retry_count >= max_retries:
        print("🎯 Question Decision: PROCEED to answer generation")
        return "generate_answers"
    else:
        print(f"🔄 Question Decision: RETRY (attempt {question_retry_count + 1}/{max_retries + 1})")
        return "retry_questions"

def answer_quality_decision_function(state: ChartQAState) -> str:
    """Decide whether to retry answers or finalize output"""
    answer_quality_met = state.get("answer_quality_met", False)
    answer_retry_count = state.get("answer_retry_count", 0)
    max_retries = state.get("max_retries", 3)
    
    if answer_quality_met or answer_retry_count >= max_retries:
        print("🎯 Answer Decision: FINALIZE output")
        return "finalize"
    else:
        print(f"🔄 Answer Decision: RETRY (attempt {answer_retry_count + 1}/{max_retries + 1})")
        return "retry_answers"
    
# --------------------------------------------------------------------------------------- Create Workflow Function
def create_chart_qa_workflow():    
    workflow = StateGraph(ChartQAState) # Create workflow
    
    # Add all nodes
    workflow.add_node("analyze_charts", analyze_charts_node)
    workflow.add_node("generate_questions", generate_questions_node)
    workflow.add_node("evaluate_questions", evaluate_questions_node)
    workflow.add_node("question_quality_check", question_quality_checker_node)
    workflow.add_node("generate_answers", generate_answers_node)
    workflow.add_node("evaluate_answers", evaluate_answers_node)
    workflow.add_node("answer_quality_check", answer_quality_checker_node)
    workflow.add_node("finalize_output", finalize_output_node)
    
    # Define the flow with conditional routing
    workflow.set_entry_point("analyze_charts")
    workflow.add_edge("analyze_charts", "generate_questions")
    workflow.add_edge("generate_questions", "evaluate_questions")
    workflow.add_edge("evaluate_questions", "question_quality_check")
    
    # Add conditional edges for question retry logic
    workflow.add_conditional_edges( "question_quality_check", question_quality_decision_function,
        {
            "retry_questions": "generate_questions",  # Retry question generation
            "generate_answers": "generate_answers"   # Proceed to answer generation
        }
    )
    
    # Continue the workflow for answers
    workflow.add_edge("generate_answers", "evaluate_answers")
    workflow.add_edge("evaluate_answers", "answer_quality_check")
    
    # Add conditional edges for answer retry logic
    workflow.add_conditional_edges( "answer_quality_check", answer_quality_decision_function,
        {
            "retry_answers": "generate_answers",  # Retry answer generation
            "finalize": "finalize_output"   # Proceed to finalization
        }
    )
    
    workflow.add_edge("finalize_output", END)
    
    # Add memory for checkpointing
    memory = MemorySaver() 
    return workflow.compile(checkpointer=memory) # Compile the workflow
