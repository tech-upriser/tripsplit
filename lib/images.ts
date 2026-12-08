/** Returns true for secure external image URLs that should bypass the local Next.js optimizer. */
export function isRemoteImageSource(src: string): boolean {
  return /^https:\/\//i.test(src)
}
