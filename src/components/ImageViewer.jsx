import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, Share2 } from 'lucide-react';

export default function ImageViewer({ imageUrl, title, open, onClose }) {
  const handleDownload = async () => {
    try {
      const a = document.createElement('a');
      a.href = imageUrl;
      a.download = `${title || 'image'}.jpg`;
      a.target = '_blank';
      a.click();
    } catch {}
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: title || 'صورة', url: imageUrl });
      } else {
        await navigator.clipboard.writeText(imageUrl);
        alert('تم نسخ رابط الصورة!');
      }
    } catch {}
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-black/95"
          onClick={onClose}
        >
          {/* Controls */}
          <div className="absolute top-4 left-0 right-0 flex items-center justify-between px-4 z-10">
            <div className="flex gap-2">
              <button
                onClick={e => { e.stopPropagation(); handleShare(); }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold backdrop-blur-sm border border-white/20"
              >
                <Share2 size={14} />
                مشاركة
              </button>
              <button
                onClick={e => { e.stopPropagation(); handleDownload(); }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold backdrop-blur-sm border border-white/20"
              >
                <Download size={14} />
                تنزيل
              </button>
            </div>
            <button
              onClick={e => { e.stopPropagation(); onClose(); }}
              className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center backdrop-blur-sm"
            >
              <X size={18} className="text-white" />
            </button>
          </div>

          {/* Image */}
          <motion.img
            initial={{ scale: 0.85 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0.85 }}
            src={imageUrl}
            alt={title}
            onClick={e => e.stopPropagation()}
            className="max-w-[90vw] max-h-[80vh] object-contain rounded-2xl shadow-2xl"
          />

          {title && (
            <p className="absolute bottom-8 text-white/70 text-sm font-bold">{title}</p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}