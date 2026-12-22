export interface DepartmentDetailResult {
  id: number;
  name: string;
  collegeId: number;
  parentDepartmentId: number | null;
}
