import * as d3 from 'd3';

export const loadCSVData = (filePath) => (dispatch) => {
  d3.csv(filePath)
    .then((data) => {
      dispatch({ type: 'LOAD_CSV_DATA', payload: data });
    })
    .catch((error) => console.error('Error loading CSV data:', error));
};
