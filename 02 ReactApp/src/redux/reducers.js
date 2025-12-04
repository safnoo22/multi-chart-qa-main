const initialState = {
  // Define your initial state here
  count: 0,
  csvData: [],
  selectedCharts: ["1188","1183"],
  selectedConcept: null, // Add selectedConcept to the initial state
  selectedConcepts: ['Climate Change and Environmental Impact Trends', 'CO2 Emissions and Climate Change Impact'], // Add selectedConcepts array to the initial state
  apiResponse: '', // Add apiResponse to the initial state
  questionsAndAnswers: [], // Add questionsAndAnswers to the initial state
};

const rootReducer = (state = initialState, action) => {
  switch (action.type) {
    case 'INCREMENT':
      return {
        ...state,
        count: state.count + 1,
      };
    case 'DECREMENT':
      return {
        ...state,
        count: state.count - 1,
      };
    case 'LOAD_CSV_DATA':
      return {
        ...state,
        csvData: action.payload,
      };
    case 'UPDATE_SELECTED_CHARTS':
      return {
        ...state,
        selectedCharts: action.payload,
      };
    case 'UPDATE_SELECTED_CONCEPT': // Add case for updating selectedConcept
      return {
        ...state,
        selectedConcept: action.payload,
      };
    case 'UPDATE_SELECTED_CONCEPTS': // Add case for updating selectedConcepts array
      return {
        ...state,
        selectedConcepts: action.payload,
      };
    case 'SAVE_RESPONSE': // Add case for saving API response
      return {
        ...state,
        apiResponse: action.payload,
      };
    case 'SAVE_QUESTIONS_AND_ANSWERS': // Add case for saving questions and answers
      return {
        ...state,
        questionsAndAnswers: action.payload,
      };
    default:
      return state;
  }
};

export default rootReducer;
