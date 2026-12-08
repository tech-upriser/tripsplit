import Image, { type ImageProps } from 'next/image'

import { isRemoteImageSource } from '@/lib/images'

type TripCoverImageProps = Omit<ImageProps, 'src' | 'unoptimized'> & {
  src: string
}

/** Optimizes local trip covers while preserving direct loading for user-supplied HTTPS URLs. */
export function TripCoverImage({ src, ...props }: TripCoverImageProps) {
  return <Image {...props} src={src} unoptimized={isRemoteImageSource(src)} />
}
