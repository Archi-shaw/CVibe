import { useReactToPrint } from 'react-to-print';
import toast from 'react-hot-toast';
import { pageStyleFor } from './printStyle';

// Browser-native PDF export ("Save as PDF"): produces selectable, ATS-readable text that matches
// the on-screen template exactly (same DOM and CSS).
export default function usePrintResume(contentRef, { title, pageSize = 'A4' } = {}) {
  return useReactToPrint({
    contentRef,
    documentTitle: (title || 'resume').replace(/[^\w\- ]+/g, '').trim() || 'resume',
    pageStyle: pageStyleFor(pageSize),
    onPrintError: () => toast.error('Could not open the print dialog. Please try again.'),
  });
}
