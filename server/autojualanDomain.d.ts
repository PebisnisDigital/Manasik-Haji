export const APP_ORIGIN: string;
export function appOrigin(host: string): string | null;
export function isAppPost(req: { method: string; headers: Record<string,string | undefined> }): boolean;
export function memberAccessUrl(href: string, resume?: boolean, pageOrigin?: string): URL;
