// Dependencies without bundled TypeScript types (translate-google, yt-search).

declare module "translate-google" {
  interface TranslateOptions {
    to: string;
    from?: string;
  }
  function translate(text: string, options: TranslateOptions): Promise<string>;
  export default translate;
}

declare module "yt-search" {
  interface YtVideo {
    title: string;
    url: string;
    videoId: string;
    timestamp: string;
    seconds: number;
  }
  interface YtSearchResult {
    videos: YtVideo[];
  }
  function ytSearch(query: string): Promise<YtSearchResult>;
  export default ytSearch;
}
