import YahooFinance from 'yahoo-finance2'

const yahooFinance = new YahooFinance({
  suppressNotices: ['yahooSurvey'],
  validation: { logErrors: false },
  queue: { concurrency: 1, interval: 250 }
})

export default yahooFinance
