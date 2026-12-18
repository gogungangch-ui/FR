import Image from "next/image";

/** รูปอาหาร ถ้าร้านยังไม่ใส่รูปจะเป็นโลโก้จาง ๆ แทน */
export function DishPhoto({ id, size }: { id: string | null; size: number }) {
  return id
    ? <Image className="photo" src={`/img/${id}`} alt="" width={size} height={size} unoptimized />
    : <span className="photo blank"><Image src="/logo.png" alt="" width={64} height={50} unoptimized /></span>;
}
