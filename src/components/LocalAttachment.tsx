'use client';
import { useEffect, useMemo } from 'react';
import { FilePlus2 } from 'lucide-react';
import type { AttachmentRecord } from '@/types';
export default function LocalAttachment({ file }: { file: AttachmentRecord }) {
  const url = useMemo(() => URL.createObjectURL(file.blob), [file.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <div className="attachment"><FilePlus2 size={15}/><a download={file.name} href={url}>{file.name}</a></div>;
}
