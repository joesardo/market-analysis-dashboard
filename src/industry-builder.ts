import * as fs from 'fs';
import * as path from 'path';

interface IndustryData {
  [industry: string]: {
    name: string;
    symbols: string[];
  };
}

/**
 * Load industry classifications from TradingView's verified data source.
 */
export class IndustryBuilder {
  private static readonly INDUSTRIES_PATH = path.join(__dirname, '..', 'all-stocks-by-industry.json');

  /**
   * Load industry data directly from TradingView JSON file
   */
  private static loadIndustryData(): Record<string, string[]> {
    try {
      if (!fs.existsSync(this.INDUSTRIES_PATH)) {
        console.error('⚠️  all-stocks-by-industry.json not found. Run: node industries-fetch.js');
        return {};
      }

      return JSON.parse(fs.readFileSync(this.INDUSTRIES_PATH, 'utf-8')) as Record<string, string[]>;
    } catch (error) {
      console.error('Error loading industry data:', error);
      return {};
    }
  }

  /**
   * Get industries from TradingView data
   * Returns industries with sorted symbols
   */
  static async getIndustries(): Promise<IndustryData> {
    const industryData = this.loadIndustryData();
    
    const industries: IndustryData = {};
    for (const [industryName, symbols] of Object.entries(industryData)) {
      industries[industryName] = {
        name: industryName,
        symbols: (symbols as string[]).sort()
      };
    }

    return industries;
  }

  /**
   * Reload industries from the current TradingView data file
   * Call this if you want fresh industry classification from TradingView
   */
  static async rebuildIndustries(): Promise<IndustryData> {
    console.log('🔄 Rebuilding industries from TradingView...');
    console.log('   Run: node industries-fetch.js');
    return this.getIndustries();
  }
}
