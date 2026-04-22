import { IsNumber, IsString, Min } from 'class-validator';

export class CreateEmployeeDto {
  @IsString()
  fullName!: string;

  @IsString()
  position!: string;

  @IsNumber()
  @Min(0)
  monthlySalary!: number;
}
