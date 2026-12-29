"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { FileText, UploadCloud } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

export function FileDropzone({
  value,
  onChange,
  accept = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf",
  label = "Upload identification",
  hint = "PDF, JPG or PNG · up to 10 MB",
  error,
}: {
  value?: string;
  onChange: (file: File | null) => void;
  accept?: string;
  label?: string;
  hint?: string;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const errorId = useId();
  const [dragging, setDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const displayedError = error || validationError;

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const updatePreview = (file: File | null) => {
    setPreviewUrl((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous);
      }
      if (file && file.type.startsWith("image/")) {
        return URL.createObjectURL(file);
      }
      return null;
    });
  };

  const handleFile = (file: File | null) => {
    if (!file) {
      setValidationError(null);
      updatePreview(null);
      onChange(null);
      return;
    }
    const extension = file.name.toLowerCase().split(".").pop();
    const allowedTypes = ["application/pdf", "image/jpeg", "image/png"];
    const allowedExtensions = ["pdf", "jpg", "jpeg", "png"];
    const valid =
      (allowedTypes.includes(file.type) ||
        (!file.type && allowedExtensions.includes(extension ?? ""))) &&
      file.size <= 10 * 1024 * 1024;
    if (!valid) {
      setValidationError("Upload a PDF, JPG, or PNG under 10 MB.");
      updatePreview(null);
      onChange(null);
      return;
    }
    setValidationError(null);
    updatePreview(file);
    onChange(file);
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        handleFile(event.dataTransfer.files[0] ?? null);
      }}
      className={cn(
        "rounded-control border border-dashed px-4 py-6 text-center transition-colors",
        dragging ? "border-primary bg-primary/5" : "border-line bg-canvas/40",
        displayedError && "border-danger",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
        aria-label={label}
        aria-describedby={displayedError ? errorId : hintId}
      />
      {value ? (
        <div className="flex flex-col items-center gap-2">
          {previewUrl ? (
            <Image
              src={previewUrl}
              alt={value}
              width={240}
              height={144}
              unoptimized
              className="max-h-36 w-auto max-w-full rounded-control border border-line object-contain"
            />
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-success/10 text-success">
              <FileText className="size-4" aria-hidden />
            </span>
          )}
          <div>
            <p className="text-sm font-medium text-ink">{value}</p>
            <p className="text-xs text-muted">Document ready to submit</p>
          </div>
          <Button
            variant="subtle"
            size="sm"
            onClick={() => {
              handleFile(null);
              if (inputRef.current) {
                inputRef.current.value = "";
              }
            }}
          >
            Choose a different file
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-full bg-surface text-muted shadow-subtle">
            <UploadCloud className="size-4" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-medium text-ink">{label}</p>
            <p id={hintId} className="mt-0.5 text-xs text-muted">
              {hint}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => inputRef.current?.click()}
          >
            Browse files
          </Button>
        </div>
      )}
      {displayedError ? (
        <p id={errorId} role="alert" className="mt-2 text-xs text-danger">
          {displayedError}
        </p>
      ) : null}
    </div>
  );
}
