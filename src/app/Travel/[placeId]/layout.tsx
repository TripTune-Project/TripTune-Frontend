import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ placeId: string }>;
}): Promise<Metadata> {
  const { placeId } = await params;
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/api/travels/${Number(placeId)}`,
      { signal: AbortSignal.timeout(3000) }
    );
    const { data } = await response.json();
    return {
      title: `${data.placeName} - 여행지 상세 정보`,
      description: `${data.placeName}의 상세 정보를 확인하세요.`,
    };
  } catch {
    // 장소 이름을 못 가져와도 화면은 떠야 하므로 기본 제목을 쓴다
    return {
      title: '여행지 상세 정보',
      description: '여행지의 상세 정보를 확인하세요.',
    };
  }
}

export default function TravelDetailLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
