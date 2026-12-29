import {z} from 'zod';
export const authSchema=z.object({email:z.string().email(),password:z.string().min(8)});
export const ipSchema=z.string().regex(/^(\d{1,3}\.){3}\d{1,3}(\/(3[0-2]|[12]?\d))?$/,'invalid IP/CIDR');
export const keySchema=z.object({name:z.string().min(1),scopes:z.array(z.string()).min(1),allowed_ips:z.array(ipSchema).optional()});
export const gpuSchema=z.object({gpu_hours:z.number().min(500),gpu_type:z.string().min(1),region:z.string().min(1),purpose:z.string().min(1)});
