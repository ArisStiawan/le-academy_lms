'use client';

import { useParams } from 'next/navigation';
import { ClassroomWorkspace } from '@/components/classroom-workspace';

export default function SiswaClassroomDetailPage() {
  const params = useParams<{ id: string }>();
  return <ClassroomWorkspace classroomId={Number(params.id)} backHref="/dashboard/siswa/classrooms" />;
}
