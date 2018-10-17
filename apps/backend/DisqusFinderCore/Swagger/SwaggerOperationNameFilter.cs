using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Controllers;
using Swashbuckle.AspNetCore.Swagger;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace DisqusFinderCore.Swagger
{
    public class SwaggerOperationNameFilter : IOperationFilter
    {
        public void Apply(Operation operation, OperationFilterContext context)
        {
            var filter = GetCustomAttributes<SwaggerMetaAttribute>(context.ApiDescription.ActionDescriptor)
                .FirstOrDefault();

            if (filter != null)
            {
                operation.OperationId = filter.OperationId;
            }
        }


        public static IEnumerable<T> GetCustomAttributes<T>(ActionDescriptor actionDescriptor) where T : Attribute
        {
            var controllerActionDescriptor = actionDescriptor as ControllerActionDescriptor;
            if (controllerActionDescriptor != null)
            {
                return controllerActionDescriptor.MethodInfo.GetCustomAttributes<T>();
            }

            return Enumerable.Empty<T>();
        }
    }
}