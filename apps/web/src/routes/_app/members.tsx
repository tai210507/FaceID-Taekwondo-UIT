import { createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tku-face-id/ui/components/alert-dialog";
import { Button } from "@tku-face-id/ui/components/button";
import { Checkbox } from "@tku-face-id/ui/components/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@tku-face-id/ui/components/empty";
import { Input } from "@tku-face-id/ui/components/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tku-face-id/ui/components/table";
import { useMutation, useQuery } from "convex/react";
import { ScanFace, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { RegisterDialog } from "@/components/register-dialog";
import { errorMessage, useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/members")({ component: MembersPage });

const fold = (s: string) => s.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "");

function MembersPage() {
  const { role } = useStaff();
  const isManager = role === "manager";
  const members = useQuery(api.members.list);
  const remove = useMutation(api.members.remove);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [registering, setRegistering] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const ids = useMemo(() => new Set(members?.map((m) => m.studentId)), [members]);
  const visible = useMemo(() => {
    const q = fold(search.trim());
    return (
      members?.filter(
        (m) => !q || fold(m.name).includes(q) || m.studentId.toLowerCase().includes(q),
      ) ?? []
    );
  }, [members, search]);
  const allVisibleSelected = visible.length > 0 && visible.every((m) => selected.has(m.studentId));

  const toggle = (studentId: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(studentId);
      else next.delete(studentId);
      return next;
    });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {members ? `${members.length} người đã đăng ký` : "Đang tải..."}
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Face ID người tập</h1>
        </div>
        {isManager && (
          <div className="flex gap-2">
            <Button
              variant="destructive"
              disabled={selected.size === 0}
              onClick={() => setConfirming(true)}
            >
              <Trash2 className="size-4" />
              Xóa đã chọn ({selected.size})
            </Button>
            <Button onClick={() => setRegistering(true)}>
              <ScanFace className="size-4" />
              Đăng ký Face ID
            </Button>
          </div>
        )}
      </header>

      <div className="relative max-w-sm">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Tìm theo tên hoặc MSSV"
          placeholder="Tìm theo tên hoặc MSSV"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {members && members.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Chưa có Face ID nào</EmptyTitle>
            <EmptyDescription>
              {isManager
                ? "Bấm Đăng ký Face ID để thêm người tập đầu tiên."
                : "Quản lý CLB cần đăng ký Face ID trước."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table aria-label="Danh sách Face ID">
          <TableHeader>
            <TableRow>
              {isManager && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Chọn tất cả người đang hiển thị"
                    checked={allVisibleSelected}
                    onCheckedChange={(on) => visible.forEach((m) => toggle(m.studentId, on))}
                  />
                </TableHead>
              )}
              <TableHead>Họ tên</TableHead>
              <TableHead>MSSV</TableHead>
              <TableHead>Ngày đăng ký</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((m) => (
              <TableRow key={m.studentId}>
                {isManager && (
                  <TableCell>
                    <Checkbox
                      aria-label={`Chọn ${m.name}`}
                      checked={selected.has(m.studentId)}
                      onCheckedChange={(on) => toggle(m.studentId, on)}
                    />
                  </TableCell>
                )}
                <TableCell className="font-medium">{m.name}</TableCell>
                <TableCell>{m.studentId}</TableCell>
                <TableCell>{new Date(m.createdAt).toLocaleDateString("vi-VN")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {isManager && (
        <RegisterDialog open={registering} onOpenChange={setRegistering} existingIds={ids} />
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa {selected.size} Face ID?</AlertDialogTitle>
            <AlertDialogDescription>
              Người bị xóa sẽ không được nhận diện nữa cho đến khi đăng ký lại. Google Sheet không
              bị thay đổi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                try {
                  await remove({ studentIds: [...selected] });
                  toast.success(`Đã xóa ${selected.size} Face ID.`);
                  setSelected(new Set());
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            >
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
