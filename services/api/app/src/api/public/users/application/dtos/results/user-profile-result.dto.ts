interface UserProfileCampusResult {
  id: number;
  name: string;
}

interface UserProfileCollegeResult {
  id: number;
  name: string;
}

interface UserProfileDepartmentResult {
  id: number;
  name: string;
}

export interface UserProfileResult {
  userId: string;
  campus: UserProfileCampusResult | null;
  college: UserProfileCollegeResult | null;
  department: UserProfileDepartmentResult | null;
}
