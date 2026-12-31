import { plural } from './format.js';

export const ATTENTION_LABELS = { no_email: 'No email', unreadable: 'Not readable', duplicate: 'Duplicates', failed: 'Failed' };

const REASONS = {
  no_email: 'We found no email address. Type it in to add this person.',
  unreadable_scan: 'Not readable: scanned file. Ask the candidate for a text version.',
  unreadable_garbled: "Not readable: the letters in this file can't be copied. Ask the candidate for a new file.",
  not_pdf_docx: 'Please upload a PDF or DOCX file.',
  old_doc: 'This is an old Word file. Save it as PDF or DOCX, then upload it again.',
  too_large: 'This file is larger than 5 MB.',
  locked: 'This file has a password. Remove it, then upload the file again.',
  damaged: "This file is damaged and can't be opened.",
  too_many_pages: 'This file has more than 10 pages, too many for a resume.',
  timeout: 'This file took too long to read.',
  error: 'Something went wrong on our side. Upload this file again.',
  not_scored: 'This application has no score yet. Open the campaign list and score it again.',
};
export function resultOf({ status, reason, duplicateOf }) {
  if (status === 'queued') return 'Waiting to be read';
  if (status === 'done') return 'Added';
  if (status === 'discarded') return 'Left out';
  if (status === 'duplicate') return reason === 'duplicate_file' ? `The same file as ${duplicateOf.name}` : `Same email address as ${duplicateOf.name}`;
  return REASONS[reason];
}

/** "15 added, 2 duplicates, 1 failed" */
export const summaryOf = ({ done, duplicate, needsAttention, failed, discarded }) =>
  [`${done} added`, duplicate && plural(duplicate, 'duplicate'), needsAttention && `${needsAttention} to look at`, failed && `${failed} failed`, discarded && `${discarded} left out`].filter(Boolean).join(', ');
