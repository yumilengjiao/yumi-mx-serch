export type Source = 'tabs' | 'bookmarks' | 'history';
export interface BrowserItem {
        readonly id: string;
        readonly source: Source;
        readonly title: string;
        readonly url: string;
        readonly tabId?: number;
}
