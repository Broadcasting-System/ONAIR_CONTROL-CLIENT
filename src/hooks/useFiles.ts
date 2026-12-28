import { useState, useCallback, useEffect } from "react";
import { FileType, UploadedFile } from "@/types/file";
import { getApiBase } from "@/lib/apiBase";
import { withMediaUrls } from "@/lib/backend";
import { toast } from "@/components/common/Toast";

export const useFiles = () => {
  const [files, setFiles] = useState<Record<FileType, UploadedFile[]>>({
    image: [],
    video: [],
    audio: [],
    presentation: [],
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 한 번도 못 불러옴 — '파일이 없어요'와 다르다
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const fetchFiles = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const BASE = getApiBase();
      // 서버 경로가 /files/ — 슬래시 없이 부르면 307 로 서버 안쪽 주소(:8000)로 돌려보내져 앱·프록시 뒤에서 실패
      const res = await fetch(`${BASE}/files/`);
      if (!res.ok) throw new Error("파일 목록을 불러오는데 실패했습니다.");

      const data = ((await res.json()) as UploadedFile[]).map(withMediaUrls);
      const grouped: Record<FileType, UploadedFile[]> = {
        image: [],
        video: [],
        audio: [],
        presentation: [],
      };
      data.forEach((file) => {
        if (grouped[file.type]) grouped[file.type].push(file);
      });
      setFiles(grouped);
      setLoaded(true);
      setFailed(false);
    } catch (err: unknown) {
      setFailed(true);
      setError((err as Error).message ?? "알 수 없는 오류가 발생했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!failed) return;
    const id = setInterval(fetchFiles, 5000);
    return () => clearInterval(id);
  }, [failed, fetchFiles]);

  const deleteFile = async (fileId: string, type: FileType) => {
    try {
      const BASE = getApiBase();
      const res = await fetch(`${BASE}/files/${fileId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("파일 삭제에 실패했습니다.");
      setFiles((prev) => ({
        ...prev,
        [type]: prev[type].filter((f) => f.id !== fileId),
      }));
      toast.success("파일을 삭제했습니다.");
    } catch (err: unknown) {
      setError((err as Error).message ?? "삭제 중 오류가 발생했습니다.");
      toast.error("파일 삭제에 실패했습니다.");
      throw err;
    }
  };

  const renameFile = async (fileId: string, type: FileType, newName: string) => {
    try {
      const BASE = getApiBase();
      const res = await fetch(`${BASE}/files/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fileId, type, newName }),
      });
      if (!res.ok) throw new Error("파일 이름 수정에 실패했습니다.");
      await fetchFiles();
      toast.success("파일 이름을 변경했습니다.");
    } catch (err: unknown) {
      setError((err as Error).message ?? "이름 수정 중 오류가 발생했습니다.");
      toast.error("파일 이름 변경에 실패했습니다.");
      throw err;
    }
  };

  return { files, down: failed && !loaded, isLoading, error, fetchFiles, deleteFile, renameFile, refetch: fetchFiles };
};
